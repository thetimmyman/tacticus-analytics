'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Check, CloudOff, Monitor, Save } from 'lucide-react'
import { Button, PageHeader, Panel } from '@tacticus/ui-kit'
import { useTheme } from '@/app/components/ThemeProvider'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { MobileActionBar } from '@/app/components/ui/MobileActionBar'
import { dbClient } from '@/app/lib/db/client'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { safeExternalHttpUrl } from '@/app/lib/validation/auth'
import { featureFlags } from '@/app/lib/utils/feature-flags'
import { EditProfileCoreFields } from './EditProfileCoreFields'
import { EditProfileApiKeySection } from './EditProfileApiKeySection'
import { EditProfilePlayerIdSection } from './EditProfilePlayerIdSection'
import { PreferredTeams } from './PreferredTeams'
import { draftFrom, patchFor, confirmedSave, type Draft } from './profile-draft'

interface EditProfileClientProps {
  userId: string
  hasDiscordLinked: boolean
  initialProfile: Parameters<typeof draftFrom>[0] & {
    player_id: string
    display_name: string
    has_api_key?: boolean
    api_key_is_valid?: boolean
    api_key_unavailable?: boolean
    api_key_last_verified?: string
    avatar_url?: string
  }
  teamOptions: string[]
  teamsUnavailable?: boolean
}

export default function EditProfileClient(props: EditProfileClientProps) {
  return (
    <EditProfileView
      key={props.initialProfile.player_id}
      {...props}
      desktop={process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'}
    />
  )
}

export function EditProfileView({
  desktop,
  canManageDiscord = featureFlags.discordAuth,
  userId,
  hasDiscordLinked,
  initialProfile: profile,
  teamOptions,
  teamsUnavailable = false
}: EditProfileClientProps & { desktop: boolean; canManageDiscord?: boolean }) {
  const router = useRouter()
  const { activeThemeChoice, previewTheme, applySavedTheme, themeSaveState } =
    useTheme()
  const saved = draftFrom(
    profile,
    activeThemeChoice || profile.theme_preference || 'guild'
  )
  const [edits, setEdits] = useState<Partial<Draft>>({})
  const draft = { ...saved, ...edits }
  const controlled = !desktop && hasDiscordLinked
  const patch = patchFor(saved, draft, controlled)
  const changes = Object.keys(patch).length
  const [saving, setSaving] = useState(false)
  const [finished, setFinished] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [error, setError] = useState('')
  const [pendingLeave, setPendingLeave] = useState<string | null>(null)
  const dirty = changes > 0 && !finished
  const locked = saving || finished || keyOpen
  const waitingTheme = themeSaveState === 'saving' && !!patch.theme_preference

  useEffect(() => () => previewTheme(null), [previewTheme])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function change(values: Partial<Draft>) {
    if (locked) return
    if (values.theme_preference)
      previewTheme(
        values.theme_preference === saved.theme_preference
          ? null
          : values.theme_preference
      )
    if ('tacticus_share_url' in values) setInvalid(false)
    setError('')
    setEdits((existing) => ({ ...existing, ...values }))
  }
  function guard(href: string) {
    if (locked) return
    if (dirty) setPendingLeave(href)
    else router.push(href)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || !dirty || waitingTheme) return
    setError('')
    if (patch.tacticus_share_url) {
      const url = safeExternalHttpUrl(patch.tacticus_share_url)
      if (!url || url.length > 2048) {
        setInvalid(true)
        document.getElementById('profile-share')?.focus()
        return
      }
      patch.tacticus_share_url = url
    }
    setSaving(true)
    try {
      const { data, error: failure } = await dbClient()
        .from(CURRENT_USER_PLAYER_MAPPING)
        .update(patch)
        .eq('user_id', userId)
        .eq('player_id', profile.player_id)
        .eq('is_current', true)
        .select(
          'timezone,discord_username,tacticus_share_url,theme_preference,primary_team,secondary_team,tertiary_team'
        )
      if (failure || !confirmedSave(data, patch)) {
        setError(
          'Could not confirm your changes. Your draft is here. Try saving again.'
        )
        return
      }
      if (patch.theme_preference) applySavedTheme(patch.theme_preference)
      setFinished(true)
      router.push('/profile')
      router.refresh()
    } catch {
      setError(
        'Could not reach your profile. Check your connection and try saving again.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-(--kit-gap) text-sm text-primary-wh40k">
      <PageHeader
        className="items-center"
        title="Edit profile"
        actions={
          <div className="flex min-w-0 max-w-full items-center gap-2.5">
            {profile.avatar_url && (
              <Image
                alt=""
                unoptimized
                src={profile.avatar_url}
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-full border border-(--card-border) object-cover"
              />
            )}
            <div className="min-w-0 wrap-anywhere">
              <div className="font-semibold">
                {profile.display_name || 'My profile'}
              </div>
              <div className="flex items-center gap-1 text-xs text-secondary-wh40k">
                {desktop ? (
                  <>
                    <Monitor aria-hidden className="size-3.5" />
                    Local display name · Unverified
                  </>
                ) : (
                  'Name synced from Tacticus'
                )}
              </div>
            </div>
          </div>
        }
      />
      <form
        method="post"
        noValidate
        onSubmit={submit}
        className="space-y-(--kit-gap)"
      >
        <fieldset
          disabled={locked}
          className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-[1.35fr_1fr]"
        >
          <legend className="sr-only">Profile preferences</legend>
          <Panel
            headingLevel={2}
            title="Preferences"
            meta={
              desktop
                ? 'Saved to this workspace.'
                : 'Preview a theme before saving your changes.'
            }
          >
            <EditProfileCoreFields
              desktop={desktop}
              controlled={controlled}
              canManageDiscord={canManageDiscord}
              invalid={invalid}
              guard={guard}
              draft={draft}
              saved={saved}
              change={change}
            />
          </Panel>
          <PreferredTeams
            saved={saved}
            draft={draft}
            change={change}
            unavailable={teamsUnavailable}
            options={teamOptions}
          />
        </fieldset>
        <MobileActionBar
          label="Save profile preferences"
          className="mx-0! mb-0! justify-end rounded-lg px-2! max-lg:border max-lg:bg-(--dropdown-bg-solid)! max-lg:shadow-lg lg:bg-transparent! lg:px-0!"
          actions={
            <>
              {error && (
                <p
                  role="alert"
                  className="flex min-w-0 flex-1 basis-64 items-center gap-2 text-sm"
                >
                  <CloudOff className="size-5 shrink-0" aria-hidden />
                  {error}
                </p>
              )}
              {!error && (
                <span
                  role="status"
                  className="mr-auto min-w-0 flex-1 basis-12 text-xs text-secondary-wh40k"
                >
                  {finished ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="size-4" aria-hidden />
                      Changes saved
                    </span>
                  ) : keyOpen ? (
                    'Finish the API key change to edit preferences.'
                  ) : waitingTheme ? (
                    'Waiting for the theme to save…'
                  ) : dirty ? (
                    changes === 1 ? (
                      '1 unsaved change'
                    ) : (
                      changes + ' unsaved changes'
                    )
                  ) : (
                    'No changes'
                  )}
                </span>
              )}
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 px-3 text-sm"
                disabled={locked}
                onClick={() => guard('/profile')}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={locked || !dirty || waitingTheme}
                className="min-h-11 gap-2 px-3 text-sm"
                loading={saving}
                loadingText="Saving…"
              >
                <Save className="size-4" aria-hidden /> Save changes
              </Button>
            </>
          }
        />
      </form>
      {desktop ? (
        <DesktopCredentialGuide />
      ) : (
        <div className="space-y-2 border-t border-(--card-border) pt-3">
          <p className="text-sm text-secondary-wh40k">
            Game account changes take effect separately.
          </p>
          <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-[1.35fr_1fr]">
            <fieldset className="min-w-0" disabled={saving || finished}>
              <legend className="sr-only">Game connection</legend>
              <EditProfileApiKeySection
                hasKey={!!profile.has_api_key}
                keyValid={!!profile.api_key_is_valid}
                unavailable={profile.api_key_unavailable}
                lastVerified={profile.api_key_last_verified ?? null}
                onEditingChange={setKeyOpen}
              />
            </fieldset>
            <EditProfilePlayerIdSection
              playerId={profile.player_id}
              disabled={locked || dirty}
              draftPending={dirty}
            />
          </div>
        </div>
      )}
      {pendingLeave && (
        <ModalShell
          size="sm"
          titleId="leave-profile"
          showCloseButton={false}
          onClose={() => setPendingLeave(null)}
        >
          <h2 className="text-lg font-semibold" id="leave-profile">
            Discard changes?
          </h2>
          <p className="my-3 text-sm text-secondary-wh40k">
            You’ll lose your unsaved preferences
            {patch.theme_preference ? ' and return to your previous theme' : ''}
            .
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              className="min-h-11 text-sm"
              type="button"
              variant="outline"
              onClick={() => setPendingLeave(null)}
            >
              Keep editing
            </Button>
            <Button
              className="min-h-11 text-sm"
              type="button"
              variant="danger"
              onClick={() => {
                previewTheme(null)
                setEdits({})
                setPendingLeave(null)
                router.push(pendingLeave)
              }}
            >
              Discard changes
            </Button>
          </div>
        </ModalShell>
      )}
    </div>
  )
}
