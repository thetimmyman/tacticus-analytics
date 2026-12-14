import type { Ref } from 'react'
import { Search } from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { Panel } from '@tacticus/ui-kit'
import type { WarMetaFilters } from '../_hooks/warMetaFilters'
import {
  defaultChoice,
  sampleSizes,
  terms,
  type Choice,
  type Side
} from './combinations'

const select =
  'min-h-11 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-sm [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_4px_center] sm:flex-none'
function options(available: number[], current: number | null) {
  return current === null || available.includes(current)
    ? available
    : [current, ...available]
}

export function CombinationControls({
  inputRef,
  side,
  choice,
  filters,
  update,
  reset
}: {
  inputRef: Ref<HTMLInputElement>
  side: Side
  choice: Choice
  filters: WarMetaFilters
  update: (choice: Partial<Choice>) => void
  reset: () => void
}) {
  const base = defaultChoice(choice.size)
  const count = Number(choice.season !== null) + Number(choice.level !== null)
  const active =
    count +
    Number(choice.min !== base.min) +
    Number(choice.sort !== base.sort) +
    Number(!!choice.search) +
    Number(choice.size === 2)
  return (
    <Panel className="overflow-visible">
      <FilterBar
        inlineSearch
        search={
          <label className="relative min-w-0 grow basis-40">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              ref={inputRef}
              aria-label="Find heroes"
              type="search"
              placeholder="Find heroes"
              maxLength={120}
              value={choice.search}
              onChange={(e) => update({ search: e.target.value })}
              className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) pr-2 pl-9 text-base placeholder:text-secondary-wh40k sm:text-sm"
            />
          </label>
        }
        primaryFilters={
          <>
            {choice.size !== 5 && (
              <select
                aria-label="Core size"
                className={select + ' basis-24'}
                value={choice.size}
                onChange={(e) =>
                  update({ size: e.target.value === '2' ? 2 : 3 })
                }
              >
                <option value="3">Trios</option>
                <option value="2">Pairs</option>
              </select>
            )}
            <select
              aria-label="Sort teams"
              className={select + ' basis-24'}
              value={choice.sort}
              onChange={(e) =>
                update({ sort: e.target.value === 'rate' ? 'rate' : 'uses' })
              }
            >
              <option value="rate">{terms(side).rate}</option>
              <option value="uses">Most used</option>
            </select>
            <select
              aria-label="Minimum uses"
              className={select + ' basis-24'}
              value={choice.min}
              onChange={(e) => update({ min: Number(e.target.value) })}
            >
              {sampleSizes.map((n) => (
                <option value={n} key={n}>
                  {n === 1 ? 'Any uses' : n + '+ uses'}
                </option>
              ))}
            </select>
          </>
        }
        secondaryInlineOnWide
        secondaryLabel="Period and tier"
        secondaryFilters={
          <>
            <select
              aria-label="War season"
              value={choice.season ?? ''}
              className={select + ' basis-32'}
              onChange={(e) =>
                update({ season: Number(e.target.value) || null })
              }
            >
              <option value="">Last 4 seasons</option>
              {options(filters.seasons, choice.season).map((n) => (
                <option key={n} value={n}>
                  Season {n}
                </option>
              ))}
            </select>
            <select
              aria-label="Battlefield tier"
              value={choice.level ?? ''}
              className={select + ' basis-24'}
              onChange={(e) =>
                update({ level: Number(e.target.value) || null })
              }
            >
              <option value="">All tiers</option>
              {options(filters.battlefieldLevels, choice.level).map((n) => (
                <option key={n} value={n}>
                  Tier {n}
                </option>
              ))}
            </select>
          </>
        }
        activeSecondaryCount={count}
        activeCount={active}
        onReset={reset}
      />
    </Panel>
  )
}
