'use client'
import Link from 'next/link'
import { Button } from '@tacticus/ui-kit'
import { Users, Crown, Plus, Hash, LogOut } from 'lucide-react'
import type { UserRole } from '@tacticus/app-core/types'
import type {
  GuildSettingsRecord,
  ClusterDetails
} from '@/app/lib/services/guild-settings-service'
import { ConfirmDialog } from '@/app/components/ui/ConfirmDialog'
import { SettingsSection } from './SettingsSection'
import type { LeaveClusterControls } from './useGuildClusterSettings'

interface ClusterSettingsPanelProps {
  userRole: UserRole
  guildConfig: GuildSettingsRecord
  loadingClusterInfo: boolean
  clusterInfo: ClusterDetails | null
  onCreateCluster: () => void
  onJoinCluster: () => void
  onRetry?: () => void
  unsaved?: boolean
  saving: boolean
  leaveCluster: LeaveClusterControls
}

export function ClusterSettingsPanel({
  userRole,
  guildConfig,
  loadingClusterInfo,
  clusterInfo,
  onCreateCluster,
  onJoinCluster,
  saving,
  onRetry,
  unsaved,
  leaveCluster
}: ClusterSettingsPanelProps) {
  const leader = userRole === 'leader'
  const linked = !!(guildConfig.cluster_id || guildConfig.cluster_code)
  const hold = unsaved && leader
  return (
    <SettingsSection
      title={linked ? 'Cluster membership' : 'Join a cluster'}
      icon={linked ? Users : Crown}
    >
      {hold && (
        <p className="border-l-2 border-(--warning) pl-2">
          Save or discard your other edits first. Membership changes reload this
          page.
        </p>
      )}
      {!linked ? (
        <>
          <p className="max-w-prose text-secondary-wh40k">
            {leader
              ? 'Connect with other guilds for shared leaderboards and raid analysis. Use an invite code or start a cluster.'
              : 'Your guild leader can create a cluster or join one with an invite code.'}
          </p>
          {leader && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={saving || hold}
                onClick={onCreateCluster}
                className="min-h-11 w-full gap-2 sm:w-auto"
              >
                <Plus aria-hidden="true" className="size-4" />
                Create new cluster
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving || hold}
                onClick={onJoinCluster}
                className="min-h-11 w-full gap-2 sm:w-auto"
              >
                <Hash aria-hidden="true" className="size-4" />
                Join with invite code
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          {loadingClusterInfo ? (
            <p role="status">Loading cluster…</p>
          ) : clusterInfo ? (
            <div className="wrap-anywhere">
              <h3 className="text-base font-semibold">
                {clusterInfo.display_name}{' '}
                <span className="font-mono text-sm font-medium text-secondary-wh40k">
                  {clusterInfo.cluster_code}
                </span>
              </h3>
              {clusterInfo.description && (
                <p className="mt-1 text-secondary-wh40k">
                  {clusterInfo.description}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status">Couldn’t load cluster details.</p>
              {onRetry && guildConfig.cluster_code && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={onRetry}
                  className="min-h-11"
                >
                  Try again
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {[
              ['/leaderboards', 'Leaderboards'],
              ...(leader
                ? [
                    ['/guild-ops/cluster-analytics', 'Cluster analytics'],
                    ['/guild-ops/cluster-management', 'Cluster management']
                  ]
                : [])
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href!}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) sm:w-auto"
              >
                {label}
              </Link>
            ))}
          </div>
          {leader && (
            <LeaveClusterAction
              clusterName={
                clusterInfo?.display_name ||
                clusterInfo?.cluster_code ||
                guildConfig.cluster_code ||
                'this cluster'
              }
              disabled={
                !!(
                  saving ||
                  loadingClusterInfo ||
                  hold ||
                  !guildConfig.cluster_code
                )
              }
              controls={leaveCluster}
            />
          )}
        </>
      )}
    </SettingsSection>
  )
}

function LeaveClusterAction({
  clusterName,
  disabled,
  controls
}: {
  clusterName: string
  disabled: boolean
  controls: LeaveClusterControls
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-(--card-border) pt-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-primary-wh40k">
          Leave this cluster
        </h3>
        <p className="text-sm text-secondary-wh40k">
          Take your guild out of {clusterName}. Your guild keeps syncing, and
          you can join another cluster with an invite code afterwards.
        </p>
      </div>
      <Button
        type="button"
        variant="danger"
        onClick={controls.onOpen}
        disabled={disabled || controls.busy}
        className="min-h-11 shrink-0"
      >
        <LogOut className="w-4 h-4 mr-2" />
        Leave cluster
      </Button>
      <ConfirmDialog
        open={controls.open}
        tone="danger"
        title={`Leave ${clusterName}?`}
        confirmLabel="Leave cluster"
        busyLabel="Leaving..."
        busy={controls.busy}
        onCancel={controls.onCancel}
        onConfirm={controls.onConfirm}
        description={
          <div className="space-y-3">
            <p>
              Every member of your guild loses access to the shared dashboards,
              leaderboards and raid data of this cluster straight away.
            </p>
            <p>
              Your guild, its members, roles and syncing stay as they are. To
              join another cluster, choose Join with invite code on this page
              once you have left.
            </p>
          </div>
        }
      />
    </div>
  )
}
