'use client'

import {
  Ban,
  Clock,
  ExternalLink,
  Footprints,
  Globe,
  Table2
} from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { excludedFaction } from './BossCard'
import type { Boss } from '../types'
import { formatNumber } from '../utils/playbook-helpers'

export function QuickStatsCard({ boss }: { boss: Boss }) {
  return (
    <Panel
      as="div"
      className="@container/brief bg-[radial-gradient(ellipse_16rem_12rem_at_0%_100%,color-mix(in_srgb,var(--accent)_16%,transparent),transparent)]"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-(--kit-gap)">
        <span aria-hidden className="flex shrink-0">
          <BossPortrait
            bossName={boss.name}
            lookupName={boss.id}
            size="header"
            variant="portrait"
            priority
            lazy={false}
          />
        </span>
        <div className="min-w-0 flex-[1_1_9rem]">
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.09em] text-secondary-wh40k">
            {boss.faction}
          </p>
          <h2 className="text-lg leading-tight font-bold wrap-anywhere text-primary-wh40k sm:text-2xl">
            {boss.name}
          </h2>
          <p className="mt-1 text-sm leading-snug text-secondary-wh40k">
            {boss.coreMechanic}
          </p>
        </div>
        <dl className="flex min-w-0 basis-full flex-wrap items-stretch gap-x-3 gap-y-1 text-xs text-secondary-wh40k @min-[43rem]/brief:basis-auto @min-[43rem]/brief:gap-x-6 @min-[43rem]/brief:border-l @min-[43rem]/brief:border-(--card-border) @min-[43rem]/brief:pl-6">
          {(
            [
              [Clock, 'Turns', boss.turnLimit],
              [Footprints, 'Move', boss.movement],
              [Ban, 'Excluded', excludedFaction(boss)]
            ] as const
          ).map(([Icon, label, value]) => (
            <div
              key={label}
              className="flex min-w-0 items-center gap-1 @min-[43rem]/brief:flex-col @min-[43rem]/brief:items-start"
            >
              <dt className="inline-flex shrink-0 items-center gap-1 font-mono text-micro font-semibold uppercase tracking-[0.08em]">
                <Icon aria-hidden className="size-3.5" />
                {label}
              </dt>
              <dd
                className={
                  'font-semibold wrap-anywhere text-primary-wh40k tabular-nums @min-[43rem]/brief:text-base' +
                  (typeof value === 'number' ? ' font-mono' : '')
                }
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  )
}

const severity = {
  critical: 'bg-(--danger)',
  high: 'bg-(--warning)',
  medium: 'bg-(--info)',
  low: 'bg-(--success)'
}

const referenceClass =
  'inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

export function BossTactics({ boss }: { boss: Boss }) {
  const refs = boss.tacticusTableIds
  const tables = refs
    ? ([
        ['Boss', refs.boss],
        ['Prime 1', refs.prime1],
        ['Prime 2', refs.prime2]
      ] as const)
    : []
  return (
    <div className="grid min-w-0 grid-cols-1 gap-(--kit-gap) lg:grid-cols-2">
      <Panel title="Threats" meta="When to expect each ability">
        <ul className="divide-y divide-(--card-border) text-sm text-secondary-wh40k">
          {boss.threats.map((threat) => (
            <li
              key={threat.ability + threat.trigger}
              className="py-2.5 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h4 className="font-semibold wrap-anywhere text-primary-wh40k">
                  {threat.ability}
                </h4>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-(--card-border) bg-(--hover-bg) px-2 py-1 text-xs font-medium capitalize text-primary-wh40k">
                  <span
                    aria-hidden
                    className={'size-2 rounded-full ' + severity[threat.danger]}
                  />
                  {threat.danger}
                </span>
              </div>
              <p className="mt-1 wrap-anywhere">{threat.trigger}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Health thresholds" meta="Changes as the boss loses HP">
        <ol className="space-y-3 text-sm text-secondary-wh40k">
          {boss.keyThresholds.map((step) => (
            <li
              key={step.modifier + step.hpLost}
              className="border-l-2 border-(--primary) pl-3"
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <b className="text-primary-wh40k tabular-nums">
                  {formatNumber(step.hpLost)} HP lost
                </b>
                <span className="text-xs font-semibold">{step.modifier}</span>
              </div>
              <p className="mt-1">{step.impact}</p>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Cooldowns">
        <dl className="space-y-3 text-sm text-primary-wh40k">
          {boss.cooldowns.map((item) => (
            <div
              key={item.ability}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2"
            >
              <dt className="font-medium wrap-anywhere">{item.ability}</dt>
              <dd className="font-semibold tabular-nums">
                {item.turns} {item.turns === 1 ? 'turn' : 'turns'}
              </dd>
              {item.notes && (
                <dd className="col-span-2 mt-0.5 text-secondary-wh40k">
                  {item.notes}
                </dd>
              )}
            </div>
          ))}
        </dl>
      </Panel>
      {(boss.wikiUrl || tables.length > 0) && (
        <Panel title="References" meta="Opens in a new tab">
          <div className="flex flex-wrap gap-2">
            {boss.wikiUrl && (
              <a
                className={referenceClass}
                href={boss.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Globe className="size-4" aria-hidden /> Tacticus Wiki{' '}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
            {tables.map(
              ([label, id]) =>
                id && (
                  <a
                    className={referenceClass}
                    key={label}
                    href={'https://www.tacticustable.com/guild-boss/' + id}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Table2 className="size-4" aria-hidden />
                    Tacticus Table · {label}
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                )
            )}
          </div>
        </Panel>
      )}
    </div>
  )
}
