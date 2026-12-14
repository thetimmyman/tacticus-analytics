import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { useLayoutEffect, useRef, type ComponentProps } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  RefreshCw
} from 'lucide-react'
import {
  Button,
  Chip,
  Input,
  Label,
  Panel,
  type StatusLabel
} from '@tacticus/ui-kit'
import type {
  GuildMode,
  OnboardingJob,
  OnboardingJobStatus,
  OnboardingProgress
} from '@tacticus/app-core/onboarding.types'
import { LeaderSeatClaim } from './LeaderSeatClaim'

type StatusType = ComponentProps<typeof StatusLabel>['type']

interface StatusDescriptor {
  label: string
  type?: StatusType
}

interface SyncStatusCardProps {
  progress: OnboardingProgress
  status: StatusDescriptor
  job: OnboardingJob | null
  latestJobStatus: string | null
  jobRelative: string | null
  lastSyncRelative: string | null
  syncMetaStatus: string | null
  guildComplete: boolean
  syncComplete: boolean
  mode: GuildMode
  pendingSync: boolean
  busy?: boolean
  onStartSync: () => void
  /** Last sync failed with GUILD_ATTESTATION_REQUIRED. */
  apiKeyRequired?: boolean
  apiKeyValue?: string
  onApiKeyChange?: (value: string) => void
}

export const JOB_STATUS_LABELS: Record<OnboardingJobStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed'
}

export function StepErrorBanner({
  title,
  message,
  fallback
}: {
  title: string
  message: string | null
  fallback: string
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-(--error-bg) p-3 text-sm wrap-anywhere text-primary-wh40k"
    >
      <AlertTriangle
        className="mt-0.5 size-4 shrink-0 text-(--danger)"
        aria-hidden="true"
      />
      <div>
        <p className="font-medium">{title}</p>
        <p>{message || fallback}</p>
      </div>
    </div>
  )
}

const MAX_STEP_ERROR_LENGTH = 300

/** Legacy rows can hold a serialized AppError with raw PostgREST text. */
export function displayableStepError(message: string | null): string | null {
  if (!message) return null
  const trimmed = message.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('{')) return null
  if (trimmed.length > MAX_STEP_ERROR_LENGTH) return null
  return trimmed
}

const linkPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-bold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none'
const linkSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

export function SyncStatusCard({
  progress,
  status,
  job,
  latestJobStatus,
  jobRelative,
  lastSyncRelative,
  syncMetaStatus,
  guildComplete,
  syncComplete,
  pendingSync,
  onStartSync,
  apiKeyRequired = false,
  apiKeyValue = '',
  onApiKeyChange,
  busy = false
}: SyncStatusCardProps) {
  const keyField = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    const field = keyField.current
    if (!apiKeyRequired || pendingSync || !field) return
    // Focus as soon as the field is enabled. A slow reply must not pull
    // someone back from a different task they started in the meantime.
    const active = document.activeElement
    if (active === document.body || field.form?.contains(active)) field.focus()
  }, [apiKeyRequired, pendingSync])
  const syncing = progress.sync_status === 'syncing'
  const failed = progress.sync_status === 'failed' || job?.status === 'failed'
  const value = Math.max(0, Math.min(100, progress.sync_progress))
  const error = displayableStepError(progress.sync_error_message)
  const jobError = displayableStepError(job?.error_message ?? null)
  const action = failed ? 'Retry sync' : 'Start data sync'
  const records = new Intl.NumberFormat('en-US').format(
    progress.sync_records_synced
  )
  const canStart =
    guildComplete &&
    !busy &&
    !pendingSync &&
    !syncing &&
    !syncComplete &&
    (!apiKeyRequired || !!apiKeyValue.trim())
  return (
    <Panel
      headingLevel={2}
      title="Sync your roster"
      meta={
        <span className="text-sm">
          Import player profiles and raid history.
        </span>
      }
    >
      <form
        method="post"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (canStart) onStartSync()
        }}
      >
        {progress.sync_status === 'failed' && !apiKeyRequired && (
          <StepErrorBanner
            title="Sync failed"
            message={error}
            fallback="Please check your API key and try again."
          />
        )}
        {apiKeyRequired && onApiKeyChange && (
          <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3">
            <Label htmlFor="syncApiKey" className="flex items-center gap-2">
              <KeyRound className="size-4 text-(--accent)" aria-hidden="true" />
              Guild API key for sync
            </Label>
            <p id="sync-key-hint" className="text-sm text-secondary-wh40k">
              Use a key for the guild above. Tacticus checks which guild it
              belongs to before the import starts.
            </p>
            <Input
              id="syncApiKey"
              ref={keyField}
              aria-describedby="sync-key-hint"
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={pendingSync}
              value={apiKeyValue}
              onChange={(event) => onApiKeyChange(event.target.value)}
              className="min-h-11 text-base sm:text-sm"
            />
          </div>
        )}
        <div className="space-y-3 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              role="status"
              className="inline-flex items-center gap-2 text-sm font-semibold"
            >
              <RefreshCw
                aria-hidden="true"
                className="size-4 text-(--accent)"
              />
              <span>
                {apiKeyRequired
                  ? 'Waiting for verification'
                  : progress.sync_status === 'failed'
                    ? 'Last import'
                    : status.label}
              </span>
            </span>
            {job &&
              !(
                progress.sync_status === 'failed' && job.status === 'failed'
              ) && (
                <Chip
                  tone={
                    job.status === 'failed'
                      ? 'bad'
                      : job.status === 'completed'
                        ? 'good'
                        : 'neutral'
                  }
                >
                  {latestJobStatus}
                </Chip>
              )}
          </div>
          {(syncing || value > 0 || progress.sync_records_synced > 0) && (
            <div className="space-y-2">
              <div
                role="progressbar"
                aria-label="Import progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={value}
                className="h-2 overflow-hidden rounded-full bg-(--card-border)"
              >
                <div
                  className="h-full rounded-full bg-(--accent)"
                  style={{ width: value + '%' }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
                <span>
                  {records}{' '}
                  {progress.sync_records_synced === 1 ? 'record' : 'records'}{' '}
                  synced
                </span>
                <strong>{value}%</strong>
              </div>
            </div>
          )}
          {job && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm text-secondary-wh40k">
              <span className="tabular-nums">
                Attempts {job.attempts}/{job.max_attempts}
              </span>
              {jobRelative && <span>Updated {jobRelative}</span>}
            </div>
          )}
          {jobError && jobError !== error ? (
            <p
              key="job-error"
              className="text-sm wrap-anywhere text-primary-wh40k"
            >
              Last error: {jobError}
            </p>
          ) : (
            job?.status === 'processing' && (
              <p
                key="job-processing"
                className="text-sm leading-relaxed text-secondary-wh40k"
              >
                We’re importing data in the background. You can leave this page.
              </p>
            )
          )}
          {(lastSyncRelative || syncMetaStatus) && (
            <p className="text-sm wrap-anywhere text-secondary-wh40k">
              {lastSyncRelative && <span>Last sync: {lastSyncRelative}</span>}
              {syncMetaStatus && (
                <span className="block">Sync status: {syncMetaStatus}</span>
              )}
            </p>
          )}
          {syncing && (
            <p className="text-sm text-secondary-wh40k">
              Checking every 10 seconds.
            </p>
          )}
        </div>
        {!syncing && !syncComplete && (
          <Button
            type="submit"
            disabled={!canStart}
            loading={pendingSync}
            loadingText="Starting…"
            className="min-h-11 w-full gap-2 text-sm"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {action}
          </Button>
        )}
      </form>
    </Panel>
  )
}

interface ProfileClaimCardProps {
  progress: OnboardingProgress
  status: StatusDescriptor
  profileComplete: boolean
  guildComplete: boolean
  syncComplete: boolean
  guildAwaitingFirstClaim?: boolean | null
  /** The seat route also demands this account's registration receipt; `null` = unknown. */
  canSelfClaimSeat?: boolean | null
  seatClaimed?: boolean
  onSeatClaimed?: () => void
  pending?: boolean
  onClaimPending?: (busy: boolean) => void
}

export function ProfileClaimCard({
  progress,
  status,
  profileComplete,
  guildComplete,
  syncComplete,
  guildAwaitingFirstClaim = false,
  canSelfClaimSeat = null,
  seatClaimed = false,
  onSeatClaimed,
  pending,
  onClaimPending
}: ProfileClaimCardProps) {
  // The server flag flips false once the seat is bound, which would swap the success panel away.
  const showSeatBootstrap = guildAwaitingFirstClaim === true || seatClaimed
  const claimOptionsUnknown = guildAwaitingFirstClaim === null && !seatClaimed
  // The seat route rejects accounts without a registration receipt (REGISTRATION_AUTHORITY_REQUIRED).
  const seatClaimAvailable =
    showSeatBootstrap && (seatClaimed || canSelfClaimSeat === true)
  // Neither claim route works until the roster has synced.
  if (!guildComplete || !syncComplete) return null
  if (profileComplete) {
    return (
      <Panel title="Your profile is linked" headingLevel={2}>
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-(--accent)"
            />
            <div className="space-y-1">
              <p className="font-semibold wrap-anywhere">
                {progress.player_name || 'Verified player'}
              </p>
              <p className="text-sm text-secondary-wh40k">
                {seatClaimed
                  ? 'You joined as a guild leader.'
                  : 'Your player profile is connected to this account.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link className={linkPrimary} href="/home">
              Open dashboard
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link className={linkSecondary} href="/dashboard">
              Raid analytics
            </Link>
            <Link className={linkSecondary} href="/profile">
              Manage profile
            </Link>
          </div>
        </div>
      </Panel>
    )
  }
  return (
    <Panel title="Link your player profile" headingLevel={2}>
      <div className="space-y-3">
        {progress.profile_status === 'failed' && (
          <StepErrorBanner
            title="Profile not linked"
            message={displayableStepError(progress.profile_error_message)}
            fallback="Check your player details and try again."
          />
        )}
        {progress.profile_status === 'pending' && (
          <p role="status" className="text-sm">
            {status.label}
          </p>
        )}
        {seatClaimAvailable && (
          <LeaderSeatClaim
            key={progress.guild_code}
            guildName={progress.guild_name}
            onClaimed={onSeatClaimed}
            disabled={pending}
            onBusyChange={onClaimPending}
          />
        )}
        {!seatClaimed && (
          <div className="space-y-3">
            <p
              className="text-sm leading-relaxed text-secondary-wh40k"
              role={claimOptionsUnknown ? 'status' : undefined}
            >
              {claimOptionsUnknown
                ? 'Checking how you can claim your seat…'
                : showSeatBootstrap && !seatClaimAvailable
                  ? 'The first player needs to verify this guild. If you have the leader key, choose Change guild, then Register New Guild. Otherwise, ask a leader for an invite once they’re linked.'
                  : showSeatBootstrap
                    ? 'Already have an invite for this player?'
                    : 'Ask a guild officer or administrator for a single-use invite for your roster entry. Have your Player API key ready.'}
            </p>
            <Link
              href="/onboarding/claim"
              className={seatClaimAvailable ? linkSecondary : linkPrimary}
            >
              Enter invite code
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </Panel>
  )
}
