'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  seasonChanges,
  type OffMetaGem,
  type TrendMetric,
  type TrendsResponse
} from '@/app/lib/meta/season-trends'
import type { HeroMapping } from '../utils/hero-mapping'
import { AtlasLineup } from './AtlasLineup'

const number = new Intl.NumberFormat('en-US')
const fraction = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const sign = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '')

function Change({
  percent,
  delta
}: {
  percent: number | null
  delta: number | null
}) {
  if (delta === null)
    return <span className="text-xs text-secondary-wh40k">One season only</span>
  if (!delta)
    return (
      <span className="text-sm font-medium text-secondary-wh40k">
        No change
      </span>
    )
  const amount = sign(delta) + number.format(Math.abs(delta))
  const percentText =
    percent !== null
      ? sign(percent) +
        (Math.abs(percent) < 0.1
          ? '<0.1'
          : fraction.format(Math.abs(percent))) +
        '%'
      : null
  return (
    <div className="flex flex-wrap items-baseline justify-end gap-x-2 tabular-nums sm:justify-start">
      <strong className={delta > 0 ? 'text-(--success)' : 'text-(--danger)'}>
        {percentText ?? amount}
      </strong>
      <span className="text-xs text-secondary-wh40k">
        {percentText ? amount : 'From zero'}
      </span>
    </div>
  )
}

function SeasonBar({
  season,
  value,
  scale,
  current = false
}: {
  season: string
  value: number | null
  scale: number
  current?: boolean
}) {
  return (
    <div
      className={`grid grid-cols-[max-content_1fr_minmax(5.5rem,auto)] items-center gap-2 tabular-nums ${current ? 'text-sm font-semibold' : 'text-xs text-secondary-wh40k'}`}
    >
      <span className="w-10">
        <span className="sr-only">Season </span>
        <span aria-hidden>S</span>
        {season}
      </span>
      <div aria-hidden className="rounded-full bg-(--hover-bg)">
        {value !== null && value > 0 ? (
          <div
            className={
              current
                ? 'h-2.5 min-w-px rounded-full bg-(--accent)'
                : 'h-1.5 min-w-px rounded-full bg-(--text-secondary)'
            }
            style={{ width: `${(100 * value) / scale}%` }}
          />
        ) : (
          <div className="h-2" />
        )}
      </div>
      <span className="text-right text-sm">
        {value === null ? 'No result' : number.format(value)}
      </span>
    </div>
  )
}

function SampleSize({
  season,
  attacks,
  lineups
}: {
  season: string
  attacks: number
  lineups?: number
}) {
  if (!attacks) return null
  return (
    <span>
      <span className="sr-only">Season </span>
      <span aria-hidden>S</span>
      {season} · {number.format(attacks)} attacks
      {lineups != null &&
        ` in ${number.format(lineups)} ${lineups === 1 ? 'result' : 'results'}`}
    </span>
  )
}

export function TrendRows({
  data,
  metric
}: {
  data: TrendsResponse
  metric: TrendMetric
}) {
  const points = seasonChanges(data.trends, metric)
  const max = Math.max(
    1,
    ...points.map(({ current, previous }) =>
      Math.max(current ?? 0, previous ?? 0)
    )
  )
  const comparable = points.filter(({ delta }) => delta !== null).length
  return (
    <>
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-x-2 bg-(--hover-bg) px-(--kit-pad) py-2 text-xs text-secondary-wh40k"
      >
        <span className="font-semibold text-primary-wh40k">
          {metric === 'damage' ? 'Average P90 damage' : 'Qualifying attacks'} ·
          Highest gain first
        </span>
        <span>
          {comparable} of {points.length}{' '}
          {points.length === 1 ? 'category' : 'categories'} in both seasons
        </span>
      </div>
      <ol
        aria-label="Team categories"
        className="divide-y divide-(--card-border)"
      >
        {points.map(({ team, current, previous, delta, percent, row }) => (
          <li
            key={team}
            className="grid min-w-0 items-center gap-x-4 gap-y-1 px-(--kit-pad) py-2.5 sm:grid-cols-[minmax(9rem,25%)_1fr] xl:grid-cols-[minmax(11rem,22%)_1fr_minmax(12rem,24%)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 sm:block">
              <h3 className="text-sm font-semibold wrap-anywhere">{team}</h3>
              <Change delta={delta} percent={percent} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <SeasonBar
                season={data.current_season}
                value={current}
                scale={max}
                current
              />
              <SeasonBar
                season={data.previous_season}
                value={previous}
                scale={max}
              />
            </div>
            <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-secondary-wh40k tabular-nums sm:col-start-2 xl:col-start-3 xl:flex-col">
              <SampleSize
                season={data.current_season}
                attacks={row.current_usage}
                lineups={row.current_lineups}
              />
              <SampleSize
                season={data.previous_season}
                attacks={row.previous_usage}
                lineups={row.previous_lineups}
              />
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}

export function SampleLineups({
  gems,
  season,
  heroMappings
}: {
  gems: OffMetaGem[]
  season: string
  heroMappings: Map<string, HeroMapping>
}) {
  return (
    <>
      <details className="px-(--kit-pad) text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium text-(--accent)">
          How these teams are picked
        </summary>
        <p className="max-w-prose pb-3 text-secondary-wh40k">
          We take the 100 highest P90 results in this attack range, divide P90
          by log₂(attacks + 1) and show up to 15 in score order. This favors
          unusual results in smaller samples. Damage may vary widely.
        </p>
      </details>
      <ol className="grid gap-px border-t border-(--card-border) bg-(--card-border) md:grid-cols-2 2xl:grid-cols-3">
        {gems.map((gem, i) => {
          const name = getBossDisplayName(gem.boss_type)
          const stage = gem.rarity_set || gem.rarity
          const query = new URLSearchParams({ boss: gem.boss_type, season })
          if (gem.rarity_set) query.set('rarity', gem.rarity_set)
          const encounter =
            gem.encounter_index === 0
              ? 'Main boss'
              : `Prime ${gem.encounter_index}${gem.sub_boss_name ? ' · ' + getBossDisplayName(gem.sub_boss_name) : ''}`
          return (
            <li
              key={[
                season,
                gem.boss_type,
                gem.rarity,
                gem.set_num,
                gem.encounter_index,
                gem.team_hash
              ].join(':')}
              className="grid min-w-0 content-start gap-2 bg-(--card-bg) px-(--kit-pad) py-2.5 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="font-semibold wrap-anywhere">
                  <span className="mr-2 text-secondary-wh40k">#{i + 1}</span>
                  {gem.meta_team || 'Other'}
                </h3>
                <span className="text-xs tabular-nums">
                  <strong className="text-base text-(--accent)">
                    {number.format(gem.damage_p90)}
                  </strong>{' '}
                  P90 · {gem.attack_count} attacks
                </span>
              </div>
              <AtlasLineup
                rec={gem}
                heroMappings={heroMappings}
                label={`Sample ${i + 1} lineup`}
              />
              <Link
                href={'/meta-atlas?' + query}
                prefetch={false}
                className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md bg-(--hover-bg) px-2 py-1 font-medium text-(--accent) hover:underline"
              >
                <span className="min-w-0 wrap-anywhere">
                  <span className="sr-only">See boss teams for </span>
                  {stage} {name} · {encounter}
                </span>
                <ArrowUpRight aria-hidden className="size-4 shrink-0" />
              </Link>
            </li>
          )
        })}
      </ol>
    </>
  )
}
