'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Button, Input } from '@tacticus/ui-kit'
import {
  CheckCircle2,
  Key,
  Eye,
  EyeOff,
  Shield,
  Lock,
  RefreshCw,
  MessageSquare,
  ArrowRight,
  Bell,
  Webhook,
  ChevronRight
} from 'lucide-react'
import type { UserRole } from '@tacticus/app-core/types'
import { TACTICUS_API } from '@tacticus/app-core/app-config'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'
import { DiscordIntegration } from '@/app/components/discord/DiscordIntegration'
import type { GuildSettingsRecord } from '@/app/lib/services/guild-settings-service'
import { SettingsSection } from './SettingsSection'
import { WebhookSettings } from './WebhookSettings'
import { HeraldNotificationToggles } from './HeraldNotificationToggles'
import { RoleReconcilerSettings } from './RoleReconcilerSettings'
import type { useGuildApiKey } from './useGuildApiKey'

export type IntegrationTone = 'success' | 'info' | 'warning' | 'muted'
export interface SummaryDetail {
  status: string
  helper: string
  tone: IntegrationTone
}

interface IntegrationSettingsPanelProps {
  userRole: UserRole
  guildConfig: GuildSettingsRecord
  proactiveTokenManagementEnabled: boolean
  connection: ReturnType<typeof useGuildApiKey>
  saving: boolean
  syncing: boolean
  syncCooldown: boolean
  onManualSync: () => void
  syncNotice?: string | null
  active: boolean
  onWebhookStatus: (enabled: boolean | null) => void
  onDraftChange: (tool: string, dirty: boolean) => void
  draftTools: string[]
  saveBarVisible: boolean
  showToolStart: () => void
}

const tools = [
  { id: 'game', label: 'Game connection', icon: Key },
  { id: 'bot', label: 'Discord bot', icon: MessageSquare },
  { id: 'hooks', label: 'Webhooks', icon: Webhook },
  { id: 'herald', label: 'Herald alerts', icon: Bell },
  { id: 'roles', label: 'Team roles', icon: Shield }
] as const
type Tool = (typeof tools)[number]['id']

export function IntegrationSettingsPanel({
  userRole,
  guildConfig,
  proactiveTokenManagementEnabled,
  connection,
  saving,
  syncing,
  syncCooldown,
  onManualSync,
  syncNotice,
  active,
  onWebhookStatus,
  onDraftChange,
  draftTools,
  saveBarVisible,
  showToolStart
}: IntegrationSettingsPanelProps) {
  const [current, select] = useState<Tool>('game')
  // Keep each editor alive after its first visit so switching tools never erases an input.
  const [opened, visit] = useState<Tool[]>([])
  function choose(id: Tool) {
    showToolStart()
    if (id !== 'game') connection.hideApiKey()
    if (!opened.includes(id)) visit((prev) => [...prev, id])
    select(id)
  }
  if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop')
    return <DesktopCredentialGuide />
  if (userRole !== 'leader')
    return (
      <SettingsSection icon={Lock} title="Leader access">
        <p>
          Your guild leader manages sync, the Discord bot and notifications
          here. You can update the shared key from{' '}
          <Link
            href="/api-keys"
            className="font-semibold underline underline-offset-2"
          >
            Guild API Key
          </Link>
          .
        </p>
      </SettingsSection>
    )
  const {
    apiKey,
    showApiKey,
    apiKeySummary,
    validationMessage,
    validationStatus,
    validatingApiKey,
    savingKey,
    hasStoredApiKey
  } = connection
  const edited = (id: Tool) =>
    id === 'game'
      ? !!apiKey
      : id === 'hooks'
        ? draftTools.some((name) => name !== 'herald-settings')
        : id === 'herald' && draftTools.includes('herald-settings')
  const busy = saving || savingKey || syncing
  const ready = hasStoredApiKey && guildConfig.api_key_is_valid !== false
  const code = guildConfig.guild_code
  return (
    <div className="grid items-start gap-(--kit-gap) lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="flex items-center gap-2 text-sm font-semibold text-primary-wh40k lg:hidden">
        <label htmlFor="integration-tool">Integration</label>
        <select
          id="integration-tool"
          value={current}
          onChange={(event) => choose(event.target.value as Tool)}
          className="input-wh40k min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
        >
          {tools.map((tool) => (
            <option key={tool.id} value={tool.id}>
              {tool.label}
              {edited(tool.id) ? ' *' : ''}
            </option>
          ))}
        </select>
      </div>
      <div
        role="group"
        aria-label="Integration"
        className={
          'hidden rounded-xl border border-(--card-border) bg-(--surface-well) p-1.5 text-sm lg:grid lg:gap-0.5 ' +
          (saveBarVisible
            ? ''
            : 'lg:sticky lg:top-[calc(7.5rem+env(safe-area-inset-top))] [@media(max-height:32rem)]:static')
        }
      >
        {tools.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === current}
            aria-controls={'integration-' + id}
            onClick={() => choose(id)}
            className="no-transition flex min-h-11 items-center gap-2 rounded-lg px-2.5 font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k aria-pressed:bg-(--card-bg) aria-pressed:font-bold aria-pressed:text-primary-wh40k aria-pressed:shadow-[inset_2px_0_0_var(--accent),inset_0_0_0_1px_var(--card-border)]"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
            {edited(id) && (
              <span>
                *<span className="sr-only">Unsaved</span>
              </span>
            )}
            {id === current && (
              <ChevronRight aria-hidden="true" className="ml-auto size-4" />
            )}
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <div
          id="integration-game"
          hidden={current !== 'game'}
          className="space-y-(--kit-gap)"
        >
          {ready && (
            <div className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">Sync guild data</h2>
                  <p className="mt-0.5 text-xs text-secondary-wh40k sm:text-sm">
                    Update raid logs and token balances with the saved key.
                  </p>
                </div>
                <Button
                  size="sm"
                  type="button"
                  onClick={onManualSync}
                  disabled={busy || syncCooldown}
                  className="min-h-11 shrink-0 gap-1.5 sm:text-sm"
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  {syncing
                    ? 'Syncing…'
                    : syncCooldown
                      ? 'On cooldown'
                      : 'Sync now'}
                </Button>
              </div>
              <div role="status" className="text-xs empty:hidden">
                {syncNotice}
                {syncCooldown &&
                  ' Sync will be available again within 30 seconds.'}
              </div>
            </div>
          )}
          <SettingsSection title="Tacticus API key" icon={Key}>
            <div className="grid items-start gap-(--kit-pad) xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-2">
                <label htmlFor="apiKey" className="block font-semibold">
                  {hasStoredApiKey ? 'Replace guild API key' : 'Guild API key'}
                </label>
                <div className="relative">
                  <Input
                    id="apiKey"
                    name="tacticus-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => connection.setApiKey(e.target.value)}
                    disabled={busy}
                    placeholder="Paste a new key"
                    className="min-h-11 pr-12 font-mono text-sm"
                    aria-describedby="key-help key-feedback"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    data-1p-ignore
                    data-lpignore="true"
                    data-bwignore="true"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-md text-secondary-wh40k hover:bg-(--hover-bg)"
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    disabled={!apiKey || busy}
                    onClick={connection.toggleApiKeyVisibility}
                  >
                    {showApiKey ? (
                      <EyeOff aria-hidden="true" className="size-5" />
                    ) : (
                      <Eye aria-hidden="true" className="size-5" />
                    )}
                  </button>
                </div>
                <p
                  className="text-xs leading-5 text-secondary-wh40k"
                  id="key-help"
                >
                  Use Guild and Guild Raid access from{' '}
                  <a
                    href={TACTICUS_API.ORIGIN}
                    rel="noopener noreferrer"
                    target="_blank"
                    className="font-medium underline underline-offset-2"
                  >
                    {TACTICUS_API.ORIGIN.replace(/^https?:\/\//, '')}
                  </a>
                  . Check it before saving.{' '}
                  {hasStoredApiKey &&
                    'The saved key stays in use until you replace it.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || !apiKey.trim() || validatingApiKey}
                    onClick={connection.handleValidateApiKey}
                    className="min-h-11 gap-1 sm:text-sm"
                  >
                    <CheckCircle2 aria-hidden="true" className="size-4" />
                    {validatingApiKey ? 'Checking…' : 'Check key'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 sm:text-sm"
                    disabled={busy || validationStatus !== 'valid'}
                    onClick={connection.saveKey}
                  >
                    {savingKey ? 'Saving…' : 'Save key'}
                  </Button>
                </div>
                <div role="status" id="key-feedback" className="empty:hidden">
                  {validationMessage && (
                    <p className="rounded-lg border border-(--card-border) p-2 text-sm">
                      {validationMessage}
                    </p>
                  )}
                </div>
              </div>
              <aside
                aria-label="Saved key status"
                className="rounded-lg border border-(--card-border) bg-(--surface-well) p-(--kit-pad)"
              >
                <h3 className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                  Saved key{' '}
                  <span className="inline-flex items-center gap-1.5 text-sm">
                    <span
                      aria-hidden="true"
                      className={
                        'size-2 rounded-full ' +
                        (apiKeySummary.tone === 'success'
                          ? 'bg-(--success)'
                          : apiKeySummary.tone === 'warning'
                            ? 'bg-(--warning)'
                            : 'bg-current')
                      }
                    />
                    {apiKeySummary.status}
                  </span>
                </h3>
                <p className="mt-1 text-sm text-secondary-wh40k">
                  {apiKeySummary.helper}
                </p>
                {hasStoredApiKey && (
                  <dl className="mt-3 space-y-2 border-t border-(--card-border) pt-2 text-xs">
                    <div className="flex flex-wrap justify-between gap-1">
                      <dt className="text-secondary-wh40k">Updated by</dt>
                      <dd className="font-medium wrap-anywhere">
                        {connection.apiKeyLastUpdatedBy}
                      </dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-1">
                      <dt className="text-secondary-wh40k">Last check</dt>
                      <dd className="font-medium tabular-nums">
                        {connection.apiKeyLastValidatedLabel}
                      </dd>
                    </div>
                  </dl>
                )}
              </aside>
            </div>
          </SettingsSection>
        </div>
        <div id="integration-bot" hidden={current !== 'bot'}>
          {opened.includes('bot') && (
            <SettingsSection title="Discord bot" icon={MessageSquare}>
              <DiscordIntegration
                guildCode={code}
                userRole={userRole}
                clusterCode={guildConfig.cluster_code || undefined}
              />
            </SettingsSection>
          )}
        </div>
        <div id="integration-hooks" hidden={current !== 'hooks'}>
          {opened.includes('hooks') && (
            <WebhookSettings
              active={active && current === 'hooks'}
              onDraftChange={onDraftChange}
              onStatusChange={onWebhookStatus}
              guildCode={code}
              guildName={guildConfig.display_name}
              canManage
              showProactiveTokenManagement={proactiveTokenManagementEnabled}
              className="space-y-(--kit-gap)"
            />
          )}
        </div>
        <div id="integration-herald" hidden={current !== 'herald'}>
          {opened.includes('herald') && (
            <SettingsSection title="Herald alerts" icon={Bell}>
              <HeraldNotificationToggles
                key={code}
                guildCode={code}
                onDraftChange={onDraftChange}
                canManage
              />
              <Link
                href="/boss-playbooks"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"
              >
                Manage role pings in Boss Playbooks{' '}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </SettingsSection>
          )}
        </div>
        <div id="integration-roles" hidden={current !== 'roles'}>
          {opened.includes('roles') && (
            <SettingsSection title="Discord team roles" icon={Shield}>
              <RoleReconcilerSettings guildCode={code} canManage />
            </SettingsSection>
          )}
        </div>
      </div>
    </div>
  )
}
