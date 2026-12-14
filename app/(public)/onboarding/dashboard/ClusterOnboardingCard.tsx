import type { ClusterActionIssue } from './onboarding-dashboard-types'
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowDown,
  Clock3,
  LoaderCircle,
  Plus,
  RefreshCw,
  Users
} from 'lucide-react'
import { Button, Chip, Input, Label } from '@tacticus/ui-kit'
import type {
  ClusterGuildSummary,
  ClusterSummary,
  ClusterSetupIssue
} from '@tacticus/app-core/onboarding.types'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { JOB_STATUS_LABELS } from './OnboardingStatusCards'
import { formatRelativeTime } from './onboarding-dashboard-utils'

interface ClusterForm {
  name: string
  code: string
  description: string
}

interface ClusterGuildForm {
  code: string
  name: string
  apiKey: string
}

interface ClusterOnboardingCardProps {
  cluster: ClusterSummary | null
  clusterGuilds: ClusterGuildSummary[]
  clusterForm: ClusterForm
  setClusterForm: Dispatch<SetStateAction<ClusterForm>>
  clusterGuildForm: ClusterGuildForm
  setClusterGuildForm: Dispatch<SetStateAction<ClusterGuildForm>>
  issue: ClusterSetupIssue | 'refresh' | null
  error: ClusterActionIssue | null
  watching: boolean
  pendingAction: string | null
  clusterRequeueTarget: string | null
  onRefresh: () => void
  onCreateCluster: () => void
  onAddGuild: () => void
  onRequeueGuild: (guildCode: string) => void
}

const input = 'min-h-11 text-base sm:text-sm'
const help = 'text-sm text-secondary-wh40k'
const button = 'min-h-11 gap-2 text-sm'
const problems = {
  cluster: 'We could not check for a cluster.',
  guilds: 'We could not load the guilds in this cluster.',
  imports: 'We could not check every import.',
  refresh:
    'We could not refresh this cluster. The last update may be out of date.'
}

function Alert({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-(--warning) bg-(--warning-bg) px-3 py-2 text-sm text-primary-wh40k wrap-anywhere"
    >
      {message}
    </p>
  )
}

function CreateCluster({
  clusterForm: form,
  setClusterForm: set,
  pendingAction,
  onCreateCluster,
  error
}: ClusterOnboardingCardProps) {
  const creating = pendingAction === 'cluster_create'
  return (
    <form
      method="post"
      className="grid gap-3 sm:grid-cols-[1fr_minmax(12rem,0.55fr)]"
      onSubmit={(event) => {
        event.preventDefault()
        onCreateCluster()
      }}
    >
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="setup-cluster-name">Cluster name</Label>
        <Input
          className={input}
          id="setup-cluster-name"
          required
          disabled={creating}
          autoComplete="off"
          value={form.name}
          onChange={(event) => set({ ...form, name: event.target.value })}
        />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="setup-cluster-code">Cluster code</Label>
        <Input
          className={input}
          id="setup-cluster-code"
          required
          disabled={creating}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          pattern="[A-Z0-9]{2,10}"
          aria-describedby="cluster-code-hint"
          value={form.code}
          onChange={(event) =>
            set({ ...form, code: event.target.value.toUpperCase() })
          }
        />
        <p className={help} id="cluster-code-hint">
          Use 2–10 letters or numbers.
        </p>
      </div>
      <div className="min-w-0 space-y-1.5 sm:col-span-full">
        <Label htmlFor="setup-cluster-description">
          Description (optional)
        </Label>
        <textarea
          rows={2}
          className="block min-h-16 w-full rounded-lg border border-(--card-border) bg-(--bg-primary) px-3 py-2 text-base text-primary-wh40k sm:text-sm"
          id="setup-cluster-description"
          disabled={creating}
          value={form.description}
          onChange={(event) =>
            set({ ...form, description: event.target.value })
          }
        />
      </div>
      {error?.action === 'create' && (
        <div className="sm:col-span-full">
          <Alert message={error.message} />
        </div>
      )}
      <Button
        className={button + ' sm:col-span-full sm:justify-self-start'}
        type="submit"
        loading={creating}
        loadingText="Creating…"
        disabled={pendingAction !== null}
      >
        <Plus className="size-4" aria-hidden="true" />
        Create cluster
      </Button>
    </form>
  )
}

function AddGuild({
  clusterGuilds,
  clusterGuildForm: form,
  setClusterGuildForm: set,
  pendingAction,
  error,
  onAddGuild
}: ClusterOnboardingCardProps) {
  const duplicate = clusterGuilds.some(
    (guild) => guild.guild_code.toUpperCase() === form.code.trim().toUpperCase()
  )
  const adding = pendingAction === 'cluster_guild'
  return (
    <form
      method="post"
      id="add-cluster-guild"
      tabIndex={-1}
      aria-labelledby="add-guild-title"
      className="min-w-0 scroll-mt-20 space-y-3 rounded-xl border border-(--card-border) bg-(--bg-secondary) p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!duplicate) onAddGuild()
      }}
    >
      <h3
        className="flex items-center gap-2 font-semibold"
        id="add-guild-title"
      >
        <Plus className="size-5 text-(--accent)" aria-hidden="true" />
        Add a guild
      </h3>
      <div className="space-y-1.5">
        <Label htmlFor="cluster-guild-code">Guild code to add</Label>
        <Input
          id="cluster-guild-code"
          className={input}
          required
          disabled={adding}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          pattern="[A-Z]{2,7}"
          aria-invalid={duplicate || undefined}
          aria-describedby="cluster-guild-code-hint"
          value={form.code}
          onChange={(event) =>
            set({ ...form, code: event.target.value.toUpperCase() })
          }
        />
        <div id="cluster-guild-code-hint">
          {duplicate ? (
            <Alert message="This guild is already linked to this cluster." />
          ) : (
            <p className={help}>Choose 2–7 letters for a new guild.</p>
          )}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cluster-guild-name">Guild display name</Label>
        <Input
          id="cluster-guild-name"
          className={input}
          required
          disabled={adding}
          autoComplete="off"
          value={form.name}
          onChange={(event) => set({ ...form, name: event.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cluster-guild-key">Guild key for import</Label>
        <Input
          id="cluster-guild-key"
          type="password"
          required
          disabled={adding}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={input}
          aria-describedby="cluster-guild-key-hint"
          value={form.apiKey}
          onChange={(event) => set({ ...form, apiKey: event.target.value })}
        />
        <p className={help} id="cluster-guild-key-hint">
          Use a leader API key with read access to Guild and Guild Raid.
        </p>
      </div>
      {error?.action === 'add' && !duplicate && (
        <Alert message={error.message} />
      )}
      <Button
        type="submit"
        className={button + ' w-full'}
        loading={adding}
        loadingText="Adding guild…"
        disabled={pendingAction !== null || duplicate}
      >
        Add and sync guild
      </Button>
    </form>
  )
}

function ImportRow({
  guild,
  canQueue,
  unavailable,
  disabled,
  error,
  submitting,
  onQueue
}: {
  guild: ClusterGuildSummary
  canQueue: boolean
  unavailable: boolean
  disabled: boolean
  error?: string
  submitting: boolean
  onQueue: () => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const { job } = guild
  const label = formatGuildDisplayLabel(guild)
  const complete = job ? job.status === 'completed' : guild.onboarding_completed
  const failed = job?.status === 'failed'
  const running = job?.status === 'processing'
  const queued = job?.status === 'queued'
  const updated = job?.updated_at ? new Date(job.updated_at) : null
  const action = failed ? 'Retry sync' : complete ? 'Sync again' : 'Queue sync'
  const status = job
    ? JOB_STATUS_LABELS[job.status]
    : unavailable
      ? 'Unavailable'
      : complete
        ? 'Setup complete'
        : 'No import recorded'
  return (
    <li className="py-3 first:pt-0">
      <div
        role="group"
        ref={row}
        tabIndex={-1}
        aria-label={label}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md"
      >
        <div className="min-w-0 flex-1 basis-44 space-y-1">
          <p className="font-medium wrap-anywhere">{label}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-secondary-wh40k tabular-nums">
            <Chip
              className="text-xs"
              tone={
                failed
                  ? 'bad'
                  : unavailable && !job
                    ? 'warn'
                    : complete
                      ? 'good'
                      : running
                        ? 'accent'
                        : 'neutral'
              }
              icon={
                running ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3 motion-safe:animate-spin"
                  />
                ) : queued ? (
                  <Clock3 aria-hidden="true" className="size-3" />
                ) : undefined
              }
            >
              <span aria-live="polite">{status}</span>
            </Chip>
            {job && (
              <span>
                {job.attempts} of {job.max_attempts} attempts
              </span>
            )}
            {updated && Number.isFinite(updated.getTime()) && (
              <time dateTime={updated.toISOString()}>
                {formatRelativeTime(updated)}
              </time>
            )}
          </div>
        </div>
        {canQueue && !running && !queued && (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={button}
            loading={submitting}
            loadingText="Queueing…"
            aria-label={action + ' for ' + label}
            onClick={() => {
              // A queued import removes the button. Keep the reader on this guild.
              row.current?.focus({ preventScroll: true })
              onQueue()
            }}
          >
            {action}
          </Button>
        )}
      </div>
      {error && !queued && !running && (
        <div className="mt-2">
          <Alert message={error} />
        </div>
      )}
    </li>
  )
}

export function ClusterOnboardingCard(props: ClusterOnboardingCardProps) {
  const {
    cluster,
    clusterGuilds: guilds,
    pendingAction,
    issue,
    error,
    watching,
    onRefresh,
    onRequeueGuild,
    clusterRequeueTarget
  } = props
  const requested = useRef(false)
  useEffect(() => {
    if (!requested.current || pendingAction !== null) return
    requested.current = false
    if (!cluster || issue || document.activeElement !== document.body) return
    const field = document.getElementById('cluster-guild-code')
    field?.focus({ preventScroll: true })
    field?.scrollIntoView?.({ block: 'center' })
  }, [cluster, issue, pendingAction])
  const canQueue = cluster?.can_requeue === true && !issue
  return (
    <div className="space-y-4 border-t border-(--card-border) p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-52 space-y-1">
          {cluster ? (
            <>
              <p className="text-sm">
                Cluster code{' '}
                <strong className="font-mono wrap-anywhere">
                  {cluster.cluster_code}
                </strong>
              </p>
              {cluster.description && (
                <p className={help + ' wrap-anywhere'}>{cluster.description}</p>
              )}
            </>
          ) : (
            !issue && (
              <p className={help}>
                Bring several guilds together to compare results and track their
                imports.
              </p>
            )
          )}
          {watching && <p className={help}>Checking every 10 seconds</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          className={button}
          disabled={pendingAction !== null}
          aria-busy={pendingAction === 'refresh'}
          onClick={onRefresh}
        >
          <RefreshCw aria-hidden="true" className="size-4 shrink-0" />
          Refresh cluster
        </Button>
      </div>
      {issue && (
        <Alert message={problems[issue] + ' Refresh to check again.'} />
      )}
      {!cluster && !issue && (
        <CreateCluster
          {...props}
          onCreateCluster={() => {
            requested.current = true
            props.onCreateCluster()
          }}
        />
      )}
      {cluster && (
        <>
          <div
            className={
              issue
                ? ''
                : 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]'
            }
          >
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Users
                    aria-hidden="true"
                    className="size-5 text-(--accent)"
                  />
                  Guild imports
                </h3>
                {!issue && guilds.length > 0 && (
                  <a
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-(--accent) hover:underline lg:hidden"
                    href="#add-cluster-guild"
                  >
                    Add a guild
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </a>
                )}
              </div>
              {!issue && !canQueue && guilds.length > 0 && (
                <p className={help}>
                  Only the cluster owner can queue another sync for a linked
                  guild.
                </p>
              )}
              {guilds.length > 0 ? (
                <ul className="divide-y divide-(--card-border)">
                  {guilds.map((guild) => (
                    <ImportRow
                      key={guild.guild_code}
                      guild={guild}
                      canQueue={canQueue}
                      error={
                        !issue &&
                        error?.action === 'queue' &&
                        error.guildCode === guild.guild_code
                          ? error.message
                          : undefined
                      }
                      unavailable={issue === 'imports'}
                      disabled={pendingAction !== null}
                      submitting={clusterRequeueTarget === guild.guild_code}
                      onQueue={() => onRequeueGuild(guild.guild_code)}
                    />
                  ))}
                </ul>
              ) : (
                !issue && <p className={help}>No guilds yet</p>
              )}
            </div>
            {!issue && <AddGuild {...props} />}
          </div>
        </>
      )}
    </div>
  )
}
