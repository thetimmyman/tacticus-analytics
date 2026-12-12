'use client'

import type { ReactNode } from 'react'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { formatCooldownWithSeconds } from '@/app/lib/token-service/format'
import {
  getTokenUsageSummary,
  getBombStatus,
  formatRelativeTime,
  getPreferenceIcon,
  formatPerformancePercent
} from './utils'
import {
  Actions,
  Claim,
  PlayerStats,
  Ready,
  getBossPreferences,
  type MemberRowProps
} from './member-list-shared'
import { LeaderRoleOverrideCell } from './LeaderRoleOverrideCell'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs font-semibold text-secondary-wh40k">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line text-primary-wh40k">
        {children}
      </dd>
    </div>
  )
}

function LastSeen({ value }: { value?: string | null }) {
  if (!value || !Number.isFinite(Date.parse(value))) return <>Unknown</>
  return (
    <time dateTime={value} title={value}>
      {formatRelativeTime(value)}
    </time>
  )
}

export function MemberRecord({
  member,
  directory,
  mobile = false
}: MemberRowProps & { mobile?: boolean }) {
  const {
    selectedSeason,
    metaTeams,
    bossPerformanceData,
    hasCluster = true,
    metaTeamOptions = [],
    metaRolesByUser = {},
    canEditMetaRoles,
    onMetaRolesChange,
    performanceLoading,
    performanceError,
    tokenData
  } = directory
  const preferences = getBossPreferences(member)
  const results = [
    ...(bossPerformanceData[member.display_name ?? ''] ?? [])
  ].sort((a, b) => b.player_vs_guild_avg - a.player_vs_guild_avg)
  const teams = {
    1: member.primary_team,
    2: member.secondary_team,
    3: member.tertiary_team
  }
  const usage = getTokenUsageSummary(member, tokenData)
  const bomb = getBombStatus(member, tokenData)
  const nextToken =
    usage &&
    usage.available !== (usage.max ?? 0) &&
    formatCooldownWithSeconds(usage.nextSeconds)
  const nextBomb =
    bomb && !bomb.available && formatCooldownWithSeconds(bomb.nextSeconds)
  return (
    <div className="min-w-0 divide-y divide-(--card-border) text-sm text-primary-wh40k [&>*:not(:first-child)]:pt-3 [&>*:not(:last-child)]:pb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <PlayerStats member={member} directory={directory} />
        {mobile ? (
          <Actions member={member} directory={directory} />
        ) : (
          <Claim member={member} />
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {mobile && (
          <Field label="Profile">
            <Claim member={member} />
          </Field>
        )}
        {selectedSeason && (
          <Field label="Availability">
            <Ready member={member} directory={directory} />
            {nextToken && (
              <span className="block text-xs">Next token in {nextToken}</span>
            )}
            {nextBomb && (
              <span className="block text-xs">Next bomb in {nextBomb}</span>
            )}
          </Field>
        )}
        <Field label="Boss Assignments">
          {member.primary_boss
            ? getBossDisplayName(member.primary_boss)
            : member.secondary_boss
              ? 'No primary'
              : 'Unassigned'}
          {member.secondary_boss && (
            <span className="block text-xs text-secondary-wh40k">
              Backup · {getBossDisplayName(member.secondary_boss)}
            </span>
          )}
          {member.assignment_notes && (
            <span className="mt-1 block">{member.assignment_notes}</span>
          )}
        </Field>
        <Field label="Boss preferences">
          {preferences.length
            ? preferences.map(({ key, boss, preference, side, source }) => (
                <span className="block" key={key}>
                  {getPreferenceIcon(preference)} ·{' '}
                  {side ? boss : getBossDisplayName(boss)}
                  {source && ' (' + source + ')'}
                </span>
              ))
            : 'None'}
        </Field>
        <Field label="Meta teams">
          {Object.values(teams).some(Boolean)
            ? Object.entries(teams).map(
                ([slot, key]) =>
                  key && (
                    <span key={slot} className="block">
                      {slot}.{' '}
                      {metaTeams.find((m) => m.team_name === key)
                        ?.display_name || key}
                    </span>
                  )
              )
            : 'No preferences'}
        </Field>
        <Field label="Herald roles">
          {member.user_id && directory.roleNotice ? (
            directory.roleNotice
          ) : (
            <LeaderRoleOverrideCell
              targetUserId={member.user_id ?? null}
              targetDisplayName={member.display_name ?? null}
              metaTeamOptions={metaTeamOptions}
              rows={
                member.user_id ? (metaRolesByUser[member.user_id] ?? []) : []
              }
              canEdit={mobile && !!canEditMetaRoles && !!member.user_id}
              onChange={(rows) => {
                if (member.user_id) onMetaRolesChange?.(member.user_id, rows)
              }}
            />
          )}
        </Field>
        {member.discord_username && (
          <Field label="Discord">{member.discord_username}</Field>
        )}
        {member.timezone && <Field label="Time zone">{member.timezone}</Field>}
      </dl>
      {(member.officer_notes || member.player_notes) && (
        <dl className="space-y-3">
          {member.officer_notes && (
            <Field label="Officer notes">{member.officer_notes}</Field>
          )}
          {member.player_notes && (
            <Field label="Player notes">{member.player_notes}</Field>
          )}
        </dl>
      )}
      <dl className="grid grid-cols-3 gap-2">
        <Field label="Last login">
          <LastSeen value={member.last_login_at} />
        </Field>
        <Field label="Last battle">
          <LastSeen value={member.last_battle_time} />
        </Field>
        <Field label="Last bomb">
          <LastSeen value={member.last_bomb_time} />
        </Field>
      </dl>
      {selectedSeason && (
        <div>
          <h3 className="mb-2 font-semibold wrap-anywhere">
            Boss results · S{selectedSeason}
          </h3>
          {results.length ? (
            <table className="w-full text-right text-xs tabular-nums sm:text-sm">
              <caption className="pb-1 text-left text-xs text-secondary-wh40k">
                Damage vs. average
              </caption>
              <thead>
                <tr className="text-secondary-wh40k">
                  <th className="text-left" scope="col">
                    Encounter
                  </th>
                  <th scope="col">Guild</th>
                  {hasCluster && <th scope="col">Cluster</th>}
                </tr>
              </thead>
              <tbody>
                {results.map((row) => (
                  <tr
                    key={[
                      row.boss_name,
                      row.encounter_id,
                      row.set_num,
                      row.rarity
                    ].join('/')}
                    className="border-t border-(--card-border)"
                  >
                    <th
                      scope="row"
                      className="py-2 pr-1 text-left font-medium wrap-anywhere"
                    >
                      {row.display_key || row.boss_name}
                    </th>
                    <td className="pl-1 font-semibold">
                      {formatPerformancePercent(row.player_vs_guild_avg)}
                    </td>
                    {hasCluster && (
                      <td className="pl-1">
                        {formatPerformancePercent(row.player_vs_cluster_avg)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-secondary-wh40k">
              {performanceLoading
                ? 'Loading results…'
                : performanceError
                  ? 'Results unavailable.'
                  : 'No boss results this season.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
