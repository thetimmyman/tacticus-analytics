'use client'

/**
 * Per-boss damage-per-token bullet bars. YOUR TARGET is the playbook target, else the
 * coaching estimate, else the guild average, with a source chip.
 */

import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { getPlaybookId } from '@/app/lib/boss-playbooks/playbook-id'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { prettyBossName } from '@/app/lib/loki/boss-display'
import { formatEncounterLabel } from '@/app/lib/format/encounter-label'
import type {
  MemberBossPerformance,
  MemberBossPerfRow
} from '@/app/lib/briefing/load-member-boss-performance'

interface BossPerformanceTableProps {
  data: MemberBossPerformance
  seasonNumber: string | null
}

function dmg(n: number | null): string {
  if (n == null) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${Math.round(n / 1000)}K`
  return `${Math.round(n)}`
}

function pct(n: number | null): string {
  if (n == null) return ''
  const r = Math.round(n)
  return `${r >= 0 ? '+' : ''}${r}%`
}

function comparisonLabel(pct: number | null) {
  if (pct == null) return 'No target comparison yet'
  if (pct === 0) return 'At target'
  return pct > 0 ? 'Above target' : 'Below target'
}

function deltaColor(n: number | null): string {
  if (n == null) return 'var(--text-secondary)'
  if (n >= 1) return 'color-mix(in srgb,var(--success) 40%,var(--text-primary))'
  if (n <= -1) return 'color-mix(in srgb,var(--danger) 40%,var(--text-primary))'
  return 'var(--text-secondary)'
}

const SOURCE_LABEL: Record<MemberBossPerfRow['targetSource'], string> = {
  playbook: 'Playbook',
  coaching: 'Coaching',
  guild: 'Guild avg'
}

function SourceChip({ source }: { source: MemberBossPerfRow['targetSource'] }) {
  const isPlaybook = source === 'playbook'
  return (
    <span
      className="inline-block max-w-full rounded-sm border px-1 py-px font-mono text-micro font-medium"
      style={{
        color: 'var(--text-primary)',
        borderColor: isPlaybook
          ? 'color-mix(in srgb, var(--accent) 50%, var(--card-border))'
          : 'var(--card-border)',
        backgroundColor: isPlaybook
          ? 'color-mix(in srgb, var(--accent) 12%, transparent)'
          : 'transparent'
      }}
    >
      {SOURCE_LABEL[source]}
    </span>
  )
}

/** Shared by the mobile card and desktop row so they cannot drift. */
function BossIdentity({ row }: { row: MemberBossPerfRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <BossPortrait
        bossName={row.bossName}
        variant="icon"
        size="small"
        showFallback
        className="shrink-0 rounded-md border border-(--card-border)"
      />
      <div className="min-w-0">
        <div className="wrap-anywhere text-sm font-semibold leading-snug text-primary-wh40k group-hover:underline">
          {prettyBossName(row.bossName)}
        </div>
        <div className="font-mono text-micro font-medium uppercase tracking-[0.05em] text-secondary-wh40k">
          {`${row.isCurrentTarget ? 'Current · ' : ''}${formatEncounterLabel(row.encounterId)}`}
        </div>
      </div>
    </div>
  )
}

function MetricTile({
  label,
  value,
  emphasis,
  delta,
  deltaTextColor,
  chip
}: {
  label: string
  value: string
  emphasis?: boolean
  delta?: string | null
  deltaTextColor?: string
  chip?: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-0.5 px-1">
      <div className="font-mono text-micro font-semibold uppercase tracking-[0.07em] text-secondary-wh40k">
        {label}
      </div>
      <div
        className={`wrap-anywhere font-mono text-sm tabular-nums ${emphasis ? 'font-bold text-primary-wh40k' : 'font-semibold text-secondary-wh40k'}`}
      >
        {value}
      </div>
      {chip}
      {delta && (
        <span
          className="block font-mono text-micro font-bold tabular-nums"
          style={{ color: deltaTextColor }}
        >
          {delta}
        </span>
      )}
    </div>
  )
}

function BulletBarTrack({
  row,
  compact = false
}: {
  row: MemberBossPerfRow
  compact?: boolean
}) {
  const vals = [row.guildAvg, row.yourTarget, row.yourAvg].filter(
    (v): v is number => v != null && v > 0
  )
  const rowMax = vals.length ? Math.max(...vals) * 1.1 : 1
  const fillPos = posOf(row.yourAvg, rowMax)
  const targetPos = posOf(row.yourTarget, rowMax)
  const guildPos = posOf(row.guildAvg, rowMax)
  const belowTarget =
    row.yourAvg != null &&
    row.yourTarget != null &&
    row.yourAvg < row.yourTarget

  return (
    <div
      className={
        'relative overflow-visible rounded-full border border-(--card-border) bg-(--surface-well) ' +
        (compact ? 'h-1.5' : 'h-2')
      }
      role="img"
      aria-label={`${prettyBossName(row.bossName)}: your ${dmg(
        row.yourAvg
      )}, ${SOURCE_LABEL[row.targetSource].toLowerCase()} target ${dmg(
        row.yourTarget
      )}, guild ${dmg(row.guildAvg)}, ${pct(row.vsTargetPct)} vs target`}
    >
      {fillPos != null && (
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${fillPos}%`,
            backgroundColor: belowTarget ? 'var(--warning)' : 'var(--success)'
          }}
        />
      )}
      {guildPos != null && (
        <div
          className={compact ? 'absolute -inset-y-1' : 'absolute -inset-y-1.5'}
          style={{
            left: `${guildPos}%`,
            transform: 'translateX(-50%)',
            borderLeft:
              '2px dashed color-mix(in srgb, var(--text-primary) 46%, transparent)'
          }}
          aria-hidden="true"
        />
      )}
      {targetPos != null && (
        <div
          className={
            (compact ? 'absolute -inset-y-1' : 'absolute -inset-y-1.5') +
            ' w-[2.5px] rounded-full'
          }
          style={{
            left: `${targetPos}%`,
            transform: 'translateX(-50%)',
            backgroundColor: 'var(--accent)',
            boxShadow: '0 0 0 1px var(--bg-primary)'
          }}
          aria-hidden="true"
        />
      )}
    </div>
  )
}

/** Per-row scale: position vs this boss's target and guild, not across bosses. */
function posOf(value: number | null, rowMax: number): number | null {
  if (value == null || value <= 0 || rowMax <= 0) return null
  return Math.min(100, (value / rowMax) * 100)
}

/** Unmapped names (prime lore names) fall back to the gallery so no row is a dead click. */
function playbookHref(
  row: MemberBossPerfRow,
  seasonNumber: string | null
): string {
  const id = getPlaybookId(prettyBossName(row.bossName))
  return getHrefWithSeason(
    id ? `/boss-playbooks/${id}` : '/boss-playbooks',
    seasonNumber
  )
}

// Hover tint and focus ring via properties that do not fight the inline background.
const ROW_LINK_CHROME =
  'group hover:filter-none transition-shadow hover:shadow-[inset_0_0_0_999px_rgba(128,128,128,0.09)] ' +
  'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-(--accent) ' +
  'focus-visible:-outline-offset-2'

const DESKTOP_GRID =
  'grid-cols-[minmax(9.5rem,1.25fr)_minmax(6rem,1.8fr)_4.75rem_5.25rem_4.25rem]'

function BulletRow({
  row,
  seasonNumber
}: {
  row: MemberBossPerfRow
  seasonNumber: string | null
}) {
  return (
    <Link
      href={playbookHref(row, seasonNumber)}
      className={`${ROW_LINK_CHROME} grid ${DESKTOP_GRID} items-center gap-3 px-4 py-2.5 ${
        row.isCurrentTarget ? 'border-l-2 border-l-(--accent)' : ''
      }`}
      style={
        row.isCurrentTarget
          ? {
              backgroundColor:
                'color-mix(in srgb, var(--accent) 6%, transparent)'
            }
          : undefined
      }
    >
      <BossIdentity row={row} />

      <BulletBarTrack row={row} />

      <div className="min-w-0 text-right leading-tight">
        <div className="font-mono text-sm font-bold tabular-nums text-primary-wh40k">
          {dmg(row.yourAvg)}
        </div>
        {row.vsTargetPct != null && (
          <div
            className="font-mono text-micro font-bold tabular-nums"
            style={{ color: deltaColor(row.vsTargetPct) }}
          >
            {pct(row.vsTargetPct)}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-0.5 text-right leading-tight">
        <div className="font-mono text-xs font-semibold tabular-nums text-primary-wh40k">
          {dmg(row.yourTarget)}
        </div>
        <div>
          <SourceChip source={row.targetSource} />
        </div>
      </div>

      <div className="min-w-0 text-right font-mono text-xs font-medium tabular-nums text-secondary-wh40k">
        {dmg(row.guildAvg)}
      </div>
      <span className="sr-only"> — open playbook</span>
    </Link>
  )
}

export default function BossPerformanceTable({
  data,
  seasonNumber
}: BossPerformanceTableProps) {
  if (data.rows.length === 0) return null

  const currentTarget = data.rows.find((r) => r.isCurrentTarget)

  return (
    <section
      className="overflow-hidden rounded-xl border border-(--card-border) bg-card-bg shadow-xs"
      aria-label="Boss performance"
      data-testid="boss-performance-table"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--card-border) bg-(--surface-well) px-4 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-primary-wh40k sm:text-base">
            Boss performance
          </h2>
          <span className="font-mono text-micro font-semibold uppercase tracking-[0.07em] text-secondary-wh40k">
            {`Damage per token${seasonNumber ? ` · Season ${seasonNumber}` : ''}`}
          </span>
          {data.overallVsGuildPct != null && (
            <span
              className="rounded-md border px-2 py-0.5 font-mono text-micro font-bold uppercase tracking-[0.05em]"
              style={{
                color: deltaColor(data.overallVsGuildPct),
                borderColor: deltaColor(data.overallVsGuildPct)
              }}
            >
              {`${pct(data.overallVsGuildPct)} vs guild`}
            </span>
          )}
        </div>
        <Link
          href={getHrefWithSeason('/player-stats', seasonNumber)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-wh40k hover:underline"
        >
          View all performance →
        </Link>
      </header>

      {/* Aligned desktop column headers + inline bar legend. */}
      <div
        className={`hidden ${DESKTOP_GRID} items-center gap-3 border-b border-(--card-border) bg-(--surface-well) px-4 py-1.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k sm:grid`}
      >
        <span>Boss</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-3.5 rounded-full"
              style={{ backgroundColor: 'var(--success)' }}
              aria-hidden="true"
            />
            You
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-[2.5px] rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
              aria-hidden="true"
            />
            Target
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3"
              style={{
                borderLeft:
                  '2px dashed color-mix(in srgb, var(--text-primary) 46%, transparent)'
              }}
              aria-hidden="true"
            />
            Guild
          </span>
        </div>
        <span className="text-right">You</span>
        <span className="text-right">Target</span>
        <span className="text-right">Guild</span>
      </div>

      {/* Below 640px: stacked cards with a slim bar and 3-up metric grid, no horizontal scroll. */}
      <div className="divide-y divide-(--card-border) sm:hidden">
        {data.rows.map((r) => (
          <Link
            key={`${r.bossName}-${r.encounterId}-card`}
            href={playbookHref(r, seasonNumber)}
            className={`${ROW_LINK_CHROME} block px-3.5 py-3 ${
              r.isCurrentTarget ? 'border-l-2 border-l-(--accent)' : ''
            }`}
            style={
              r.isCurrentTarget
                ? {
                    backgroundColor:
                      'color-mix(in srgb, var(--accent) 6%, transparent)'
                  }
                : undefined
            }
          >
            <BossIdentity row={r} />
            <div className="mt-2.5 px-0.5">
              <BulletBarTrack row={r} compact />
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-(--card-border) bg-(--surface-well) py-2 text-center">
              <MetricTile label="Guild avg" value={dmg(r.guildAvg)} />
              <MetricTile
                label="Target"
                value={dmg(r.yourTarget)}
                chip={<SourceChip source={r.targetSource} />}
              />
              <MetricTile
                label="Your avg"
                value={dmg(r.yourAvg)}
                emphasis
                delta={r.vsTargetPct != null ? pct(r.vsTargetPct) : null}
                deltaTextColor={deltaColor(r.vsTargetPct)}
              />
            </div>
            <span className="sr-only"> — open playbook</span>
          </Link>
        ))}
      </div>

      {/* Desktop (≥640px): per-boss bullet bars. */}
      <div className="hidden divide-y divide-(--card-border) sm:block">
        {data.rows.map((r) => (
          <BulletRow
            key={`${r.bossName}-${r.encounterId}`}
            row={r}
            seasonNumber={seasonNumber}
          />
        ))}
      </div>

      {currentTarget && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) bg-(--surface-well) px-4 py-2 text-xs text-secondary-wh40k">
          <span>
            <span className="font-semibold text-primary-wh40k">
              {`Current target: ${prettyBossName(currentTarget.bossName)}`}
            </span>
            <span>
              {` · ${comparisonLabel(currentTarget.vsTargetPct)}.${
                data.strongestAlternate
                  ? ` If the directive changes, ${prettyBossName(data.strongestAlternate)} is your strongest proven alternate.`
                  : ''
              }`}
            </span>
          </span>
          <Link
            href={getHrefWithSeason('/boss-playbooks', seasonNumber)}
            className="inline-flex items-center min-h-11 text-sm font-semibold text-primary-wh40k hover:underline"
          >
            All bosses →
          </Link>
        </footer>
      )}
    </section>
  )
}
