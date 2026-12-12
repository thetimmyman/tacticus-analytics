'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  targetCounts,
  levelLabel,
  targetRowKey,
  type MergedRow
} from '../model'
import { TargetEncounter, type TargetContext } from './TargetRows'

function stageKey(row: MergedRow) {
  return [row.boss_type, row.rarity, row.set].join('__')
}

export function TargetsAccordion({
  rows,
  scope,
  context
}: {
  rows: MergedRow[]
  scope: MergedRow[]
  context: TargetContext
}) {
  const [open, toggle] = useState<Set<string>>(new Set())
  const reveal = useRef<HTMLElement | null>(null)
  useEffect(() => {
    reveal.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
    reveal.current = null
  }, [open])
  const names = new Map(
    scope
      .filter((row) => row.encounter_id === 0)
      .map((row) => [stageKey(row), row.display_name])
  )
  const groups = new Map<string, MergedRow[]>()
  for (const row of rows) {
    const key = stageKey(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return (
    <div className="space-y-2 @min-[55rem]/targets:hidden">
      {Array.from(groups, ([key, encounters]) => {
        const stage = encounters[0]!
        const isOpen = open.has(key)
        const counts = targetCounts(encounters, context.planSkips)
        const name = names.get(key) ?? getBossDisplayName(stage.boss_type)
        return (
          <article
            key={key}
            className="min-w-0 overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)"
          >
            <button
              type="button"
              aria-expanded={isOpen}
              className="flex min-h-16 w-full items-center gap-2 px-(--kit-pad) py-2 text-left hover:bg-(--hover-bg) focus-visible:-outline-offset-2 aria-expanded:bg-(--hover-bg)"
              onClick={(event) => {
                if (!isOpen)
                  reveal.current = event.currentTarget.closest('article')
                toggle((prev) => {
                  const next = new Set(prev)
                  if (next.has(key)) next.delete(key)
                  else next.add(key)
                  return next
                })
              }}
            >
              <span aria-hidden className="shrink-0">
                <BossPortrait
                  bossName={stage.boss_type}
                  size="small"
                  variant="icon"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold wrap-anywhere">
                  {name}
                </span>
                <span className="mt-0.5 block text-xs text-secondary-wh40k">
                  {levelLabel(stage.rarity, stage.set)} · {counts.set}/
                  {encounters.length} set
                  {counts.skipped > 0
                    ? ' · ' + counts.skipped + ' skipped'
                    : ''}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <strong className="block text-base tabular-nums">
                  {counts.set
                    ? Number(counts.total.toFixed(3)).toLocaleString('en-US')
                    : '—'}
                </strong>
                <span className="block text-xs text-secondary-wh40k">
                  tokens
                </span>
              </span>
              <ChevronDown
                className={
                  'size-4 shrink-0 text-secondary-wh40k ' +
                  (isOpen ? 'rotate-180' : '')
                }
                aria-hidden
              />
            </button>
            {isOpen && (
              <div className="divide-y divide-(--card-border) border-t border-(--card-border)">
                {encounters.map((r) => (
                  <TargetEncounter
                    key={targetRowKey(r)}
                    row={r}
                    context={context}
                  />
                ))}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
