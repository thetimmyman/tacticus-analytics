'use client'

import { ArrowRight } from 'lucide-react'
import { formatDamage } from '@tacticus/app-core/formatters'
import { formatEncounterLabel } from '@/app/lib/format/encounter-label'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import {
  SwapChips,
  CONFIDENCE_LABEL,
  CLASSIFICATION_META
} from '@/app/components/briefing/officer/SwapChips'
import type {
  MemberBossVerdict,
  MemberClassification,
  Confidence,
  RecentAttackPoint
} from '@/app/lib/officer-briefing/types'

const damageReading = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0
})
export type HeroIconMap = Map<string, string>

function ClassificationBadge({
  classification,
  confidence
}: {
  classification: MemberClassification
  confidence: Confidence
}) {
  const meta = CLASSIFICATION_META[classification]
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold"
        style={{ color: 'var(--text-primary)', borderColor: meta.color }}
      >
        {meta.label}
      </span>
      <span className="text-xs font-medium text-secondary-wh40k">
        {CONFIDENCE_LABEL[confidence]}
      </span>
    </span>
  )
}

/** Small hero icon row; falls back to a full name when no icon maps. */
function HeroIconRow({
  heroes,
  mow,
  iconMap
}: {
  heroes: string[]
  mow: string | null
  iconMap: HeroIconMap
}) {
  const resolve = (name: string): string | null =>
    iconMap.get(name) ?? iconMap.get(name.toLowerCase()) ?? null

  if (heroes.length === 0 && !mow) {
    return <span className="text-xs italic text-secondary-wh40k">unknown</span>
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {heroes.map((hero) => {
        const icon = resolve(hero)
        return icon ? (
          <img
            key={`hero-${hero}`}
            src={icon}
            alt={hero}
            title={hero}
            loading="lazy"
            className="size-10 rounded-lg border border-(--card-border) object-cover"
          />
        ) : (
          <span
            key={`hero-${hero}`}
            title={hero}
            className="rounded-sm bg-(--bg-secondary) px-1 py-0.5 text-xs text-secondary-wh40k"
          >
            {hero}
          </span>
        )
      })}
      {mow && (
        <>
          <span className="mx-0.5 text-xs text-secondary-wh40k">+</span>
          {(() => {
            const icon = resolve(mow)
            return icon ? (
              <img
                key={`mow-${mow}`}
                src={icon}
                alt={mow}
                title={`${mow} (MoW)`}
                loading="lazy"
                className="size-10 rounded-lg border border-(--card-border) object-cover ring-1 ring-[color-mix(in_srgb,var(--accent)_50%,transparent)]"
              />
            ) : (
              <span
                key={`mow-${mow}`}
                title={`${mow} (MoW)`}
                className="rounded-sm bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] px-1 py-0.5 text-xs text-primary-wh40k"
              >
                {mow}
              </span>
            )
          })()}
        </>
      )}
    </div>
  )
}

function surfacingNarrative(verdict: MemberBossVerdict): string {
  const target = getBossDisplayName(verdict.bossName)
  switch (verdict.classification) {
    case 'needs_support_wrong_team':
      return `A different team from this roster could deal more damage to ${target}.`
    case 'needs_support_correct_team':
      return `This team is the best match for ${target} on this roster. Recent attacks fell short of its expected damage.`
    case 'doing_great':
      return `Recent attacks on ${target} beat the estimate for this roster.`
    case 'roster_limited':
      return `Damage on ${target} is below average. The current roster has no stronger team available.`
    case 'insufficient_data':
      return `Too few attacks on ${target} to make a recommendation.`
  }
}

function StatBlock({
  label,
  value,

  sub
}: {
  label: string
  value: string

  sub?: string | null
}) {
  return (
    <div className="rounded-md border border-[color-mix(in_srgb,var(--card-border)_60%,transparent)] px-3 py-2">
      <p className="text-xs font-medium text-secondary-wh40k">{label}</p>
      <p className="text-lg font-bold tabular-nums text-primary-wh40k">
        {value}
      </p>
      {sub && <p className="text-xs text-secondary-wh40k">{sub}</p>}
    </div>
  )
}

/** The expectation is constant for one boss and tier. Keep the baseline and all
 * bars in the same plot. Labels and exact readings sit outside that scale. */
function RecentAttacksChart({ points }: { points: RecentAttackPoint[] }) {
  if (!points.length) return null
  const expected = points.find((p) => p.expected != null)?.expected ?? null
  const max = Math.max(...points.map((p) => p.damage), expected ?? 0)
  if (max <= 0) return null
  return (
    <div className="rounded-lg border border-(--card-border) px-3 pt-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-semibold text-primary-wh40k">
          Recent attacks
        </h3>
        <span className="text-xs text-secondary-wh40k">
          {expected != null ? (
            <>
              <span
                className="mr-1 inline-block w-4 border-t border-dashed align-middle"
                aria-hidden
              />
              Expected {formatDamage(expected, 1)}
            </>
          ) : (
            'No estimate'
          )}
        </span>
      </div>
      <div className="relative flex h-20 items-end gap-1.5" aria-hidden="true">
        {points.map((p) => (
          <div
            key={p.startedAt + ':' + p.damage}
            className="flex h-full flex-1 items-end justify-center"
          >
            <div
              className="w-full max-w-10 rounded-t"
              title={damageReading.format(p.damage)}
              style={{
                height: Math.max(1, (p.damage / max) * 100) + '%',
                backgroundColor:
                  expected == null
                    ? 'var(--accent)'
                    : p.damage < expected
                      ? 'var(--warning)'
                      : 'var(--success)'
              }}
            />
          </div>
        ))}
        {expected != null && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-(--text-primary)"
            style={{ bottom: (expected / max) * 100 + '%' }}
          />
        )}
      </div>
      <div
        className="mb-1 flex gap-1.5 border-t border-(--card-border) pt-1 text-center text-xs text-secondary-wh40k"
        aria-hidden="true"
      >
        {points.map((p, i) => (
          <span key={p.startedAt + ':' + p.damage} className="flex-1">
            {i + 1}
          </span>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer rounded py-3 text-sm font-semibold text-primary-wh40k hover:underline">
          Attack history ({points.length})
        </summary>
        <ol
          aria-label="Attack history"
          className="mb-2 divide-y divide-(--card-border) text-xs tabular-nums text-secondary-wh40k"
        >
          {points.map((p, i) => (
            <li
              key={p.startedAt + ':' + p.damage}
              className="flex flex-wrap items-center justify-between gap-1 py-2"
            >
              <span>
                {i + 1}.{' '}
                <time dateTime={p.startedAt}>
                  {p.startedAt.slice(0, 16).replace('T', ' ')}
                </time>
              </span>
              <strong className="text-primary-wh40k">
                {damageReading.format(p.damage)}
              </strong>
              {p.expected != null && (
                <span>
                  {p.damage === p.expected
                    ? 'At estimate'
                    : damageReading.format(Math.abs(p.damage - p.expected)) +
                      (p.damage > p.expected ? ' above' : ' below')}
                </span>
              )}
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}
export function HeadlineVerdict({
  verdict,
  iconMap,
  recentAttacks
}: {
  verdict: MemberBossVerdict
  iconMap: HeroIconMap
  recentAttacks: RecentAttackPoint[]
}) {
  const meta = CLASSIFICATION_META[verdict.classification]
  const upside = verdict.readyNowUpside
  const { teamUsed, bestFieldable } = verdict
  const sameTeam =
    teamUsed != null &&
    bestFieldable != null &&
    teamUsed.heroes.length > 0 &&
    teamUsed.mow === bestFieldable.mow &&
    teamUsed.heroes.length === bestFieldable.heroes.length &&
    teamUsed.heroes.every((hero, i) => hero === bestFieldable.heroes[i])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BossPortrait
            bossName={getBossDisplayName(verdict.bossName)}
            size="small"
            variant="icon"
            lazy={false}
            className="shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-secondary-wh40k">
              {getBossDisplayName(verdict.bossName)}
              {formatEncounterLabel(verdict.encounterId, 'dot')}
              {verdict.rarity ? ` · ${verdict.rarity}` : ''}
            </p>
            <ClassificationBadge
              classification={verdict.classification}
              confidence={verdict.confidence}
            />
          </div>
        </div>
      </div>

      {/* Why this person surfaced */}
      <div>
        <p className="mb-1 text-xs font-medium text-secondary-wh40k">
          Why review this member?
        </p>
        <p className="text-sm text-secondary-wh40k">
          {surfacingNarrative(verdict)}
        </p>
      </div>

      {/* Recommended next step — muted for roster_limited / insufficient. */}
      <div className="rounded-lg border-l-2 border-(--accent) bg-(--bg-secondary) px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-primary-wh40k">
          Recommended next step
        </p>
        <p
          className="text-sm"
          style={{
            color: meta.muted ? 'var(--text-secondary)' : 'var(--text-primary)'
          }}
        >
          {verdict.recommendation}
        </p>
      </div>
      {/* Stat pair: ready-now upside / evidence (target score is in the header). */}
      <div className="grid grid-cols-2 gap-2">
        <StatBlock
          label="Estimated gain"
          value={
            upside != null && upside > 0 && !meta.muted
              ? `+${formatDamage(upside, 0)}`
              : '—'
          }
          sub="per attack"
        />
        <StatBlock
          label="Evidence"
          value={`${verdict.battleCount}`}
          sub={`attack${verdict.battleCount === 1 ? '' : 's'}`}
        />
      </div>

      {/* Ready-now upside — explicitly labeled as a population-average estimate. */}
      {upside != null && upside > 0 && !meta.muted && (
        <p className="text-xs text-secondary-wh40k">
          Estimated gain uses average results from comparable teams.
        </p>
      )}

      {/* Roster-supported context: team used → best fieldable, hero icons. */}
      <div className="space-y-2 rounded-md border border-[color-mix(in_srgb,var(--card-border)_60%,transparent)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-secondary-wh40k">
            Team comparison
          </p>
          <span className="flex items-center gap-2">
            {verdict.swaps.length > 0 && (
              <span className="text-xs text-secondary-wh40k">
                {verdict.swaps.length} swap
                {verdict.swaps.length === 1 ? '' : 's'}
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <p className="text-xs font-medium text-secondary-wh40k">
              {sameTeam ? 'Team used · Best available' : 'Team used'}
            </p>
            <HeroIconRow
              heroes={verdict.teamUsed?.heroes ?? []}
              mow={verdict.teamUsed?.mow ?? null}
              iconMap={iconMap}
            />
          </div>
          {!sameTeam && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-secondary-wh40k">
                Best available team
              </p>
              <HeroIconRow
                heroes={verdict.bestFieldable?.heroes ?? []}
                mow={verdict.bestFieldable?.mow ?? null}
                iconMap={iconMap}
              />
            </div>
          )}
        </div>

        {/* One decimal: with 0, M-band values round to whole millions and understate the gain. */}
        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="text-secondary-wh40k">
            Actual{' '}
            {verdict.actualAvg != null
              ? formatDamage(verdict.actualAvg, 1)
              : '—'}
          </span>
          <ArrowRight
            className="h-3.5 w-3.5 text-secondary-wh40k"
            aria-hidden
          />
          <span className="font-semibold text-primary-wh40k">
            Estimated{' '}
            {verdict.expectedForBestFieldable != null
              ? formatDamage(verdict.expectedForBestFieldable, 1)
              : '—'}
          </span>
          <span className="text-xs text-secondary-wh40k">per attack</span>
        </div>

        <SwapChips swaps={verdict.swaps} />

        {(verdict.bestFieldable?.heroes.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-wh40k">
            <span>
              Uses {verdict.bestFieldable!.heroes.length} owned character
              {verdict.bestFieldable!.heroes.length === 1 ? '' : 's'} at
              eligible power.
            </span>
            <span className="font-medium text-primary-wh40k">
              Fieldable now
            </span>
          </div>
        )}
      </div>

      {/* Per-attack history vs the roster expectation. */}
      <RecentAttacksChart points={recentAttacks} />
    </div>
  )
}

export function CompactVerdictRow({ verdict }: { verdict: MemberBossVerdict }) {
  const meta = CLASSIFICATION_META[verdict.classification]
  return (
    <li className="flex flex-wrap items-center justify-between gap-1.5 py-2">
      <div className="min-w-0">
        <p className="text-xs font-medium text-primary-wh40k">
          {getBossDisplayName(verdict.bossName)}
          {verdict.encounterId > 0 ? ` · P${verdict.encounterId}` : ''}
        </p>
        <p className="text-xs text-secondary-wh40k">
          {verdict.actualAvg != null ? formatDamage(verdict.actualAvg, 0) : '—'}{' '}
          avg
          {' · '}
          {CONFIDENCE_LABEL[verdict.confidence]}
        </p>
      </div>
      <span
        className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold"
        style={{ color: 'var(--text-primary)', borderColor: meta.color }}
      >
        {meta.label}
      </span>
    </li>
  )
}
