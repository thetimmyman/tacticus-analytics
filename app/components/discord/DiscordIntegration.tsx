'use client'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { dbClient } from '@/app/lib/db/client'
import { Button } from '@tacticus/ui-kit'
import { Copy, RefreshCw, Plus, CheckCircle2 } from 'lucide-react'
import { createComponentLogger } from '@/app/lib/logging/client'
import { cn } from '@/app/lib/utils/cn'
import { useGuildDisplayLabel } from '@/app/lib/hooks/useGuildDisplayLabel'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { BotCommandGuide } from './BotCommandGuide'

const logger = createComponentLogger('components.discord.DiscordIntegration')
const DISCORD_APP_ID =
  process.env.NEXT_PUBLIC_DISCORD_APPLICATION_ID || '1362473802243637389'
const BOT_INVITE_BASE_URL = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_APP_ID}&permissions=2048&scope=bot%20applications.commands`

interface DiscordInvite {
  id: number
  invite_code: string
  created_at: string
  expires_at: string | null
  is_active: boolean
  current_uses: number
  max_uses: number
}

interface DiscordMapping {
  discord_guild_id: string
  linked_at: string
  is_active: boolean
}

interface DiscordIntegrationProps {
  guildCode: string
  userRole: 'member' | 'officer' | 'leader'
  clusterCode?: string
  className?: string
}

type DiscordErrorKind = 'missing_tables' | 'permission' | 'generic'

interface DiscordErrorState {
  kind: DiscordErrorKind
  message: string
}

const DISCORD_TABLE_MISSING_CODE = '42P01'
const DISCORD_PERMISSION_CODE = '42501'

function resolveDiscordError(
  error: unknown,
  fallback: string
): DiscordErrorState {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: string }).code
      : undefined

  if (code === DISCORD_TABLE_MISSING_CODE) {
    return {
      kind: 'missing_tables',
      message: 'Discord setup is unavailable. Try again later.'
    }
  }

  if (code === DISCORD_PERMISSION_CODE) {
    return {
      kind: 'permission',
      message: 'Your account doesn’t have access to this Discord connection.'
    }
  }

  return {
    kind: 'generic',
    message: fallback
  }
}

export function DiscordIntegration({
  guildCode,
  userRole,
  clusterCode,
  className
}: DiscordIntegrationProps) {
  const [invites, setInvites] = useState<DiscordInvite[]>([])
  const [mappings, setMappings] = useState<DiscordMapping[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  const [removing, selectInvite] = useState<DiscordInvite | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copy, setCopy] = useState<{
    id: number
    kind: 'link' | 'code'
    fallback?: string
  } | null>(null)
  const [notice, report] = useState('')
  const fallback = useRef<HTMLInputElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<DiscordErrorState | null>(null)
  const hasMounted = useHasMounted()

  const supabase = useMemo(() => dbClient(), [])
  const isMember = userRole === 'member'
  const guildDisplayLabel = useGuildDisplayLabel(guildCode)

  const loadDiscordData = useCallback(async () => {
    try {
      setLoading(true)
      setFailed(false)
      setCopy(null)
      report('')
      setError(null)

      const { data: inviteData, error: inviteError } = await supabase
        .from('discord_invite_codes')
        .select('*')
        .eq('guild_code', guildCode)
        .order('created_at', { ascending: false })

      if (inviteError) throw inviteError
      const filteredInvites =
        inviteData?.filter(
          (invite) =>
            invite.is_active &&
            (!invite.expires_at ||
              new Date(invite.expires_at).getTime() > Date.now()) &&
            (invite.current_uses ?? 0) < (invite.max_uses ?? 0)
        ) ?? []
      setInvites(filteredInvites as DiscordInvite[])

      const { data: mappingData, error: mappingError } = await supabase
        .from('discord_server_guilds')
        .select('*')
        .eq('game_guild_code', guildCode)
        .eq('is_active', true)

      if (mappingError) throw mappingError
      setMappings((mappingData || []) as DiscordMapping[])
    } catch (error) {
      logger.error({ err: error }, 'Failed to load Discord data:')
      setFailed(true)
      setInvites([])
      setMappings([])
      setError(
        resolveDiscordError(
          error,
          'Failed to load Discord information. Please try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }, [guildCode, supabase])

  const createInviteCode = async () => {
    try {
      if (creating || loading || failed || isMember) return
      setCreating(true)
      setError(null)
      report('')

      const { data, error } = await supabase
        .from('discord_invite_codes')
        .insert({
          guild_code: guildCode,
          cluster_code: clusterCode ?? null,
          invite_scope: 'guild',
          max_uses: 1,
          expires_at: new Date(
            Date.now() + 30 * 24 * 60 * 60 * 1000
          ).toISOString() // 30 days
        })
        .select()
        .single()

      if (error) throw error

      setInvites((prev) => [data as DiscordInvite, ...prev])
      report('Invite created. Copy the bot link or code below.')
    } catch (error) {
      logger.error({ err: error }, 'Failed to create invite code:')
      setError(
        resolveDiscordError(error, 'Unable to create a Discord invite code.')
      )
    } finally {
      setCreating(false)
    }
  }

  const deactivateInvite = async (inviteId: number) => {
    if (deleting || isMember || failed) return
    setDeleting(true)
    setError(null)
    report('')
    try {
      const { error } = await supabase
        .from('discord_invite_codes')
        .update({ is_active: false })
        .eq('id', inviteId)

      if (error) throw error

      setInvites((prev) => prev.filter((invite) => invite.id !== inviteId))
      if (copy?.id === inviteId) setCopy(null)
      report('Invite disabled.')
    } catch (error) {
      logger.error({ err: error }, 'Failed to deactivate invite:')
      setError(
        resolveDiscordError(error, 'Unable to deactivate the invite code.')
      )
    } finally {
      setDeleting(false)
      selectInvite(null)
      requestAnimationFrame(() => add.current?.focus())
    }
  }

  useEffect(() => {
    if (isMember) {
      setLoading(false)
      return
    }
    void loadDiscordData()
  }, [isMember, loadDiscordData])

  const copyInvite = async (invite: DiscordInvite, kind: 'code' | 'link') => {
    const value =
      kind === 'code'
        ? invite.invite_code
        : BOT_INVITE_BASE_URL +
          '&state=' +
          encodeURIComponent(invite.invite_code)
    if (
      invite.expires_at &&
      new Date(invite.expires_at).getTime() <= Date.now()
    ) {
      setInvites((current) => current.filter((row) => row.id !== invite.id))
      report('This invite expired. Create a new one to connect.')
      return
    }
    report('')
    try {
      await navigator.clipboard.writeText(value)
      setCopy({ id: invite.id, kind })
    } catch {
      setCopy({ id: invite.id, kind, fallback: value })
      requestAnimationFrame(() => fallback.current?.select())
    }
  }
  function formatDate(time: string) {
    const date = new Date(time)
    if (!hasMounted || !Number.isFinite(date.getTime())) return '—'
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
      date
    )
  }
  if (isMember)
    return <p>Ask your guild’s officers or leader to connect Discord.</p>
  const links = mappings.filter((mapping) => mapping.is_active)
  return (
    <div
      className={cn(
        'space-y-(--kit-pad) text-sm text-primary-wh40k',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
          <p className="flex items-center gap-1.5 font-semibold">
            {!!links.length && (
              <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
            )}
            {loading
              ? 'Checking servers…'
              : failed
                ? 'Connection unavailable'
                : links.length
                  ? links.length +
                    ' server' +
                    (links.length === 1 ? '' : 's') +
                    ' connected'
                  : 'No server connected'}
          </p>
          <p className="text-xs text-secondary-wh40k">{guildDisplayLabel}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11 gap-2"
          onClick={loadDiscordData}
          disabled={loading || creating || deleting}
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          {failed ? 'Try again' : 'Refresh'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="border-l-2 border-(--danger) pl-2">
          {error.message}
        </p>
      )}
      {!failed && !loading && (
        <>
          {links.length > 0 && (
            <ul className="space-y-1">
              {links.map((mapping) => (
                <li
                  key={mapping.discord_guild_id}
                  className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-(--hover-bg) px-3 py-2"
                >
                  <span>Server · …{mapping.discord_guild_id.slice(-4)}</span>
                  <span className="text-xs text-secondary-wh40k">
                    Linked {formatDate(mapping.linked_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-(--kit-gap)">
            <div className="min-w-0 flex-1 basis-40">
              <h3 className="font-semibold">Bot invites · {invites.length}</h3>
              <p className="text-xs text-secondary-wh40k">
                Each new invite works once and expires in 30 days.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              ref={add}
              className="min-h-11 gap-1"
              disabled={creating || deleting}
              onClick={createInviteCode}
            >
              <Plus aria-hidden="true" className="size-4" />
              {creating ? 'Creating…' : 'Create invite'}
            </Button>
          </div>
          <p role="status" className="font-medium empty:hidden">
            {notice}
          </p>
          {invites.length ? (
            <ul className="space-y-2">
              {invites.map((invite) => (
                <li
                  key={invite.id}
                  className="rounded-lg border border-(--card-border) p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <code className="text-base font-semibold tracking-wider wrap-anywhere select-text">
                      {invite.invite_code}
                    </code>
                    <span className="text-xs tabular-nums text-secondary-wh40k">
                      {invite.expires_at
                        ? 'Expires ' + formatDate(invite.expires_at)
                        : 'No expiry'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-secondary-wh40k">
                    Created {formatDate(invite.created_at)} ·{' '}
                    {invite.current_uses ?? 0} of {invite.max_uses ?? 0} uses
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 md:flex md:flex-wrap [&>button]:min-h-11 [&>button:last-child]:col-span-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => copyInvite(invite, 'link')}
                    >
                      <Copy
                        aria-hidden="true"
                        className="hidden size-3 sm:block"
                      />
                      Copy Bot Link
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => copyInvite(invite, 'code')}
                    >
                      <Copy
                        aria-hidden="true"
                        className="hidden size-3 sm:block"
                      />
                      Copy Code
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      className="w-full md:w-auto"
                      disabled={deleting || creating}
                      onClick={() => selectInvite(invite)}
                    >
                      Disable
                    </Button>
                  </div>
                  {copy?.id === invite.id && (
                    <div className="mt-1.5 text-xs">
                      <p role="status">
                        {copy.fallback
                          ? 'Clipboard unavailable. Copy the selected text.'
                          : copy.kind === 'link'
                            ? 'Bot link copied.'
                            : 'Invite code copied.'}
                      </p>
                      {copy.fallback && (
                        <input
                          className="mt-1 min-h-11 w-full min-w-0 rounded-md border border-(--card-border) bg-(--card-bg) px-2 font-mono text-primary-wh40k"
                          aria-label={
                            copy.kind === 'link' ? 'Bot link' : 'Invite code'
                          }
                          ref={fallback}
                          readOnly
                          value={copy.fallback}
                          onFocus={(event) => event.target.select()}
                        />
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-(--hover-bg) p-(--kit-pad) text-secondary-wh40k">
              No active invites. Create one to connect a Discord server.
            </p>
          )}
          <details
            open={links.length === 0}
            className="border-t border-(--card-border)"
          >
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">
              How to connect a server
            </summary>
            <ol className="ml-5 list-decimal space-y-2 text-sm text-secondary-wh40k">
              <li>
                Create an invite and choose <strong>Copy Bot Link</strong>. Open
                it in a new tab.
              </li>
              <li>
                Select a server where you have Manage Server permission.
                Authorize the bot.
              </li>
              <li>
                Check <code>/status</code> in Discord. If you still need to link
                the server, use <code>/link</code> with the invite code.
              </li>
            </ol>
            <p className="mt-3 text-xs text-secondary-wh40k">
              Invite links are private. For manual setup, replace the
              placeholder with your code.
            </p>
            <code className="mt-1 block rounded-lg bg-(--hover-bg) p-2 text-xs wrap-anywhere select-text">
              {BOT_INVITE_BASE_URL + '&state=<INVITE_CODE>'}
            </code>
          </details>
        </>
      )}
      <BotCommandGuide />
      <ConfirmDialog
        open={!!removing}
        title="Disable this invite?"
        tone="danger"
        description="This code and its bot link will stop working. Servers already connected will stay linked."
        confirmLabel="Disable invite"
        busy={deleting}
        busyLabel="Disabling…"
        onCancel={() => selectInvite(null)}
        onConfirm={() => {
          if (removing) void deactivateInvite(removing.id)
        }}
      />
    </div>
  )
}
