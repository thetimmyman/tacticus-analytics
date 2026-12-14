'use client'
import { useCallback, useEffect, useState, useRef, type FormEvent } from 'react'
import Link from 'next/link'
import { PageHeader, Button } from '@tacticus/ui-kit'
import { Check, Save, Eye, Undo2 } from 'lucide-react'
import { useHasMounted } from '@/app/lib/hooks/useHasMounted'
import { useToast } from '@/app/hooks/useToast'
import type { UserRole } from '@tacticus/app-core/types'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import type { GuildSettingsRecord } from '@/app/lib/services/guild-settings-service'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { saveGuildSettingsAction } from '@/app/(dashboard)/guild-management/settings/actions'
import { IdentitySettingsPanel } from './IdentitySettingsPanel'
import { IntegrationSettingsPanel } from './IntegrationSettingsPanel'
import { ClusterSettingsPanel } from './ClusterSettingsPanel'
import { PrivacySettingsPanel } from './PrivacySettingsPanel'
import { SettingsSection } from './SettingsSection'
import { DangerZonePanel } from './DangerZonePanel'
import { PermissionsMatrixPanel } from './PermissionsMatrixPanel'
import { ClusterSettingsDialogs } from './ClusterSettingsDialogs'
import { useGuildClusterSettings } from './useGuildClusterSettings'
import { useGuildManualSync } from './useGuildManualSync'
import { useGuildApiKey } from './useGuildApiKey'
import {
  loadDraft,
  changedSections,
  saveInput,
  type GuildDraft
} from './settings-draft'
import { SettingsTabs, type Area } from './SettingsTabs'

const areaNames = {
  identity: 'Identity',
  privacy: 'Privacy',
  danger: 'Guild status'
}

interface GuildSettingsClientProps {
  initialConfig: GuildSettingsRecord
  fromThemeEditor?: boolean
  userRole: UserRole
  currentUserDisplayName?: string | null
  isAppAdmin?: boolean
  proactiveTokenManagementEnabled?: boolean
}

export default function GuildSettingsClient({
  initialConfig,
  fromThemeEditor = false,
  userRole,
  currentUserDisplayName = null,
  isAppAdmin = false,
  proactiveTokenManagementEnabled = false
}: GuildSettingsClientProps) {
  const { toast } = useToast()

  const [config, setConfig] = useState(initialConfig)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [draft, setDraft] = useState(() => loadDraft(initialConfig))
  const [active, setActive] = useState<Area>(() =>
    userRole === 'leader' && !fromThemeEditor ? 'integrations' : 'identity'
  )
  const dirty = changedSections(config, draft)
  const editable = userRole === 'leader' || userRole === 'officer'
  const overview =
    active === 'identity' || active === 'privacy' || active === 'danger'
  function update(changes: Partial<GuildDraft>) {
    setDraft((prev) => ({ ...prev, ...changes }))
    setSuccess(false)
    setError(null)
  }
  function discard() {
    setDraft(loadDraft(config))
    setSuccess(false)
    setError(null)
  }
  const [exploreCacheSyncing, setExploreCacheSyncing] = useState(false)
  const [deletingGuild, setDeletingGuild] = useState(false)

  const clearError = useCallback(() => setError(null), [])
  const {
    notice: syncNotice,
    syncing,
    lastSyncTime,
    syncCooldown,
    handleManualSync
  } = useGuildManualSync(
    config.guild_code,
    setConfig,
    initialConfig.last_successful_sync,
    clearError
  )
  const {
    clusterInfo,
    retryCluster,
    loadingClusterInfo,
    showClusterWizard,
    showJoinCluster,
    openClusterWizard,
    openJoinCluster,
    closeClusterWizard,
    closeJoinCluster,
    handleClusterCreated,
    leaveCluster
  } = useGuildClusterSettings(config)

  const hasMounted = useHasMounted()

  const formatMountedDateTime = useCallback(
    (date: Date, fallback = 'Recently') => {
      if (!hasMounted || !Number.isFinite(date.getTime())) return fallback
      // eslint-disable-next-line no-restricted-syntax -- guarded by hasMounted
      return date.toLocaleString()
    },
    [hasMounted]
  )

  const connection = useGuildApiKey({
    config,
    setConfig,
    currentUserDisplayName,
    formatDateTime: formatMountedDateTime
  })
  const lastSync =
    lastSyncTime && Number.isFinite(lastSyncTime.getTime())
      ? formatMountedDateTime(lastSyncTime, 'Recorded')
      : 'None recorded'
  const panel = (id: Area) => ({
    'data-section': id,
    id: 'settings-panel-' + id,
    'aria-labelledby': 'settings-tab-' + id,
    role: 'tabpanel',
    hidden: active !== id
  })

  const [draftTools, setDraftTools] = useState<string[]>([])
  const handleToolChange = useCallback((tool: string, dirty: boolean) => {
    setDraftTools((current) =>
      current.includes(tool) === dirty
        ? current
        : dirty
          ? [...current, tool]
          : current.filter((name) => name !== tool)
    )
  }, [])
  const handleWebhookStatus = useCallback((enabled: boolean | null) => {
    setConfig((previous) =>
      previous.discord_webhook_enabled === enabled
        ? previous
        : { ...previous, discord_webhook_enabled: enabled }
    )
  }, [])
  const hasIntegrationDraft = !!connection.apiKey || draftTools.length > 0
  const pending = dirty.length !== 0 || hasIntegrationDraft
  useEffect(() => {
    if (!pending) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [pending])

  const handleExploreCacheSync = useCallback(async () => {
    setExploreCacheSyncing(true)

    try {
      const response = await fetch('/api/explore/refresh-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guild_code: config.guild_code
        })
      })

      const data = await response
        .json()
        .catch(() => ({ error: 'Invalid response format' }))

      if (!response.ok) {
        throw new Error(
          extractErrorMessage(data, 'Failed to refresh public data cache')
        )
      }

      toast.success(
        'Public data cache refreshed',
        'Public pages will use the latest saved settings.'
      )
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to refresh public data cache'
      toast.error('Cache refresh failed', message)
    } finally {
      setExploreCacheSyncing(false)
    }
  }, [config.guild_code, toast])

  const handleDeleteGuild = useCallback(async () => {
    if (deletingGuild || !isAppAdmin) return

    setDeletingGuild(true)
    try {
      const response = await fetch('/api/admin/guild-cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_guild',
          guild_ids: [config.id]
        })
      })

      const data = await response.json().catch(() => null)

      if (!response.ok || !data?.success) {
        const resultError = Array.isArray(data?.results)
          ? data.results.find(
              (item: Record<string, unknown>) => item?.success === false
            )
          : null
        const message =
          resultError?.error ||
          data?.details ||
          data?.error ||
          'Guild deletion failed'
        throw new Error(message)
      }

      toast.success(
        'Guild deleted',
        `${formatGuildDisplayLabel(
          {
            display_name: config.display_name,
            guild_tag: config.guild_tag,
            guild_code: config.guild_code
          },
          config.guild_code
        )} has been removed from analytics.`
      )

      setTimeout(() => {
        window.location.replace('/')
      }, 1200)
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to delete guild. Please try again.'
      toast.error('Deletion failed', message)
    } finally {
      setDeletingGuild(false)
    }
  }, [
    config.id,
    config.guild_code,
    config.display_name,
    config.guild_tag,
    deletingGuild,
    isAppAdmin,
    toast
  ])

  const locked = saving || deletingGuild || connection.savingKey
  const pendingSections = dirty.map((id) => areaNames[id]).join(', ')
  const name = formatGuildDisplayLabel(config)
  const overviewEnd = useRef<HTMLDListElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  function showToolStart() {
    const end = overviewEnd.current?.getBoundingClientRect().bottom
    const bar = controls.current?.getBoundingClientRect().top
    if (end !== undefined && bar !== undefined && end < bar - 1) {
      window.scrollBy({ top: end - bar, behavior: 'instant' })
    }
  }
  function navigate(next: Area) {
    showToolStart()
    if (next !== 'integrations') connection.hideApiKey?.()
    setActive(next)
  }
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty.length || !editable || locked) return
    const invalid = event.currentTarget.querySelector<HTMLInputElement>(
      'input[type="url"]:invalid'
    )
    if (invalid) {
      navigate('identity')
      setError('Enter a full address for each link or leave it blank.')
      requestAnimationFrame(() => {
        invalid.focus()
        invalid.reportValidity()
      })
      return
    }
    setSaving(true)
    setSuccess(false)
    setError(null)
    try {
      const result = await saveGuildSettingsAction(saveInput(config, draft))
      if (!result.success) {
        setError('Couldn’t save your settings. Your edits are here. Try again.')
        return
      }
      setConfig(result.data)
      setDraft(loadDraft(result.data))
      setSuccess(true)
      toast.success(
        'Guild settings saved',
        dirty.includes('privacy')
          ? 'Public pages may take a moment to update.'
          : pendingSections
      )
    } catch {
      setError(
        'Couldn’t confirm the save. Check your connection and try again.'
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <div
      className="space-y-(--kit-gap) [&_[role=tabpanel]_:is(input,button,select,textarea,a,summary,[tabindex])]:scroll-mt-40"
      onFocusCapture={(event) => {
        const target = event.target
        if (
          !target.closest('[role="tabpanel"]') ||
          !target.matches(':focus-visible')
        )
          return
        const bounds = controls.current?.getBoundingClientRect()
        if (!bounds || bounds.top > 80) return
        const rect = target.getBoundingClientRect()
        if (rect.top < bounds.bottom + 4)
          target.scrollIntoView?.({ block: 'center', behavior: 'instant' })
      }}
    >
      <PageHeader
        kicker={name + ' · ' + userRole}
        title="Guild settings"
        meta={
          <span className="flex items-center gap-1.5 text-xs font-medium text-secondary-wh40k">
            <span
              aria-hidden="true"
              className={
                'size-2 rounded-full ' +
                (config.enabled ? 'bg-(--success)' : 'bg-(--warning)')
              }
            />
            {config.enabled ? 'Analytics on' : 'Analytics off'}
          </span>
        }
      />
      <dl
        ref={overviewEnd}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-(--card-border) bg-(--card-border) md:grid-cols-4"
      >
        {[
          ['Game key', connection.apiKeySummary.status],
          ['Last successful sync', lastSync],
          [
            'Discord webhooks',
            config.discord_webhook_enabled == null
              ? 'Unknown'
              : config.discord_webhook_enabled
                ? 'Enabled'
                : 'Disabled'
          ],
          [
            'Cluster',
            config.cluster_id || config.cluster_code ? 'Linked' : 'Independent'
          ]
        ].map(([label, value]) => (
          <div
            key={label}
            className="min-w-0 bg-(--card-bg) px-(--kit-pad) py-2"
          >
            <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
              {label}
            </dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums wrap-anywhere text-primary-wh40k">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div
        ref={controls}
        className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-30 space-y-1.5 bg-(--bg-primary) [@media(max-height:32rem)]:static"
      >
        <SettingsTabs
          active={active}
          change={navigate}
          dirty={hasIntegrationDraft ? ['integrations', ...dirty] : dirty}
        />
        {editable && (overview || dirty.length > 0) && (
          <div className="rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-1.5 text-primary-wh40k shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div
                role="status"
                className="min-w-0 flex-1 pl-1 text-xs wrap-anywhere sm:text-sm"
              >
                {dirty.length > 0 ? (
                  <>
                    <strong className="block sm:inline">Unsaved </strong>
                    {pendingSections}
                  </>
                ) : (
                  <span className="flex items-center gap-1">
                    <Check aria-hidden="true" className="size-4 shrink-0" />
                    {success ? 'Settings saved' : 'Up to date'}
                  </span>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                disabled={!dirty.length || locked}
                onClick={discard}
                className="min-h-11 gap-1"
              >
                <Undo2 aria-hidden="true" className="size-4" />
                Discard
              </Button>
              <Button
                form="guild-profile-settings"
                type="submit"
                size="sm"
                className="min-h-11 gap-1"
                disabled={locked || !dirty.length}
              >
                <Save aria-hidden="true" className="size-4" />
                {saving ? 'Saving…' : 'Save'}
                <span className="sr-only"> guild settings</span>
              </Button>
            </div>
            {error && (
              <p
                role="alert"
                className="border-l-2 border-(--danger) px-2 py-1 text-sm"
              >
                {error}
              </p>
            )}
          </div>
        )}
      </div>
      <section {...panel('integrations')}>
        <form method="post" onSubmit={(event) => event.preventDefault()}>
          <IntegrationSettingsPanel
            active={active === 'integrations'}
            onWebhookStatus={handleWebhookStatus}
            saveBarVisible={dirty.length > 0}
            showToolStart={showToolStart}
            draftTools={draftTools}
            onDraftChange={handleToolChange}
            userRole={userRole}
            guildConfig={config}
            proactiveTokenManagementEnabled={proactiveTokenManagementEnabled}
            connection={connection}
            saving={saving}
            syncing={syncing}
            syncCooldown={syncCooldown}
            onManualSync={handleManualSync}
            syncNotice={syncNotice}
          />
        </form>
      </section>
      <section {...panel('identity')} className="space-y-(--kit-gap)">
        {fromThemeEditor && (
          <aside
            aria-label="Guild theme notice"
            className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-2 text-sm text-primary-wh40k"
          >
            <p className="min-w-0 flex-1 basis-72">
              Guild theme editing is unavailable. You can still update your
              guild’s public details here.
            </p>
            {pending ? (
              <p className="py-2 text-xs text-secondary-wh40k">
                Save or discard your changes before opening your profile.
              </p>
            ) : (
              <Link
                href="/profile/edit"
                className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4 hover:text-accent-wh40k"
              >
                Change your personal theme
              </Link>
            )}
          </aside>
        )}
        <form
          id="guild-profile-settings"
          method="post"
          noValidate
          onSubmit={handleSave}
        >
          <IdentitySettingsPanel
            displayName={name}
            guildTag={config.guild_tag}
            draft={draft}
            update={update}
            saving={locked || !editable}
          />
        </form>
        {active === 'identity' && (
          <ClusterSettingsPanel
            onRetry={retryCluster}
            unsaved={pending}
            userRole={userRole}
            guildConfig={config}
            loadingClusterInfo={loadingClusterInfo}
            clusterInfo={clusterInfo}
            onCreateCluster={openClusterWizard}
            onJoinCluster={openJoinCluster}
            saving={locked}
            leaveCluster={leaveCluster}
          />
        )}
      </section>
      <section {...panel('permissions')} tabIndex={0}>
        <PermissionsMatrixPanel />
      </section>
      <section {...panel('privacy')}>
        <SettingsSection
          title="Public visibility"
          description="Choose what appears on Explore and public leaderboards."
          icon={Eye}
        >
          <PrivacySettingsPanel
            explorePrivacyMode={draft.privacy}
            onExplorePrivacyModeChange={(privacy) => update({ privacy })}
            obfuscationPercent={draft.obfuscation}
            onObfuscationPercentChange={(obfuscation) =>
              update({ obfuscation })
            }
            disabled={locked || !editable}
            hasPendingChanges={dirty.includes('privacy')}
            onExploreCacheSync={handleExploreCacheSync}
            exploreCacheSyncing={exploreCacheSyncing}
          />
        </SettingsSection>
      </section>
      <section {...panel('danger')}>
        {active === 'danger' && (
          <DangerZonePanel
            displayName={name}
            guildCode={config.guild_code}
            enabled={draft.enabled}
            onEnabledChange={(enabled) => update({ enabled })}
            saving={saving || connection.savingKey}
            deleting={deletingGuild}
            canModifyStatus={editable}
            canDeleteGuild={isAppAdmin}
            onDeleteGuild={handleDeleteGuild}
          />
        )}
      </section>
      <ClusterSettingsDialogs
        guild={config}
        showCreate={showClusterWizard}
        showJoin={showJoinCluster}
        onCloseCreate={closeClusterWizard}
        onCloseJoin={closeJoinCluster}
        onClusterCreated={handleClusterCreated}
      />
    </div>
  )
}
