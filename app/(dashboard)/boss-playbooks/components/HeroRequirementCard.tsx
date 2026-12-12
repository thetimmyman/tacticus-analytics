'use client'

import { useId } from 'react'
import { ChevronDown, Trash2 } from 'lucide-react'
import { getRankIndexFromName, RANK_NAMES } from '@/app/lib/tacticus/ranks'
import { HeroSummary } from './RequirementCard'
import {
  levelFields,
  RARITY_OPTIONS,
  type HeroDraft
} from './min-requirements/requirements-shared'

const field =
  'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-sm font-normal text-primary-wh40k placeholder:text-secondary-wh40k aria-invalid:border-(--danger)'
const menu =
  field +
  ' [--select-arrow-space:1.4rem] [background-size:16px_16px] [background-position:right_4px_center]'
type Props = {
  hero: HeroDraft
  expanded: boolean
  error: { field: string; message: string } | null
  listId: string
  toggle: () => void
  update: (next: HeroDraft) => void
  remove: () => void
}
export default function HeroRequirementCard({
  hero,
  expanded,
  error,
  listId,
  toggle,
  update,
  remove
}: Props) {
  const id = useId()
  const invalid = (name: string) =>
    error?.field === name
      ? { 'aria-invalid': true, 'aria-describedby': id + '-error' }
      : {}
  return (
    <li className="min-w-0 rounded-lg border border-(--card-border) bg-(--bg-secondary)">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={toggle}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg p-2 hover:bg-(--hover-bg)"
      >
        <HeroSummary hero={hero} />
        <span className="sr-only">
          {expanded ? 'Collapse minimums' : 'Edit minimums'}
        </span>
        <ChevronDown
          aria-hidden
          className={
            'size-4 shrink-0 text-secondary-wh40k ' +
            (expanded ? 'rotate-180' : '')
          }
        />
      </button>
      <div id={id} hidden={!expanded}>
        {expanded && (
          <div className="@container/unit grid min-w-0 gap-2 border-t border-(--card-border) p-2 text-xs font-medium text-secondary-wh40k">
            <div className="grid min-w-0 grid-cols-1 gap-2 @min-[15rem]/unit:grid-cols-2 @min-[27rem]/unit:grid-cols-[1.2fr_1fr_1fr]">
              <label className="min-w-0 @min-[15rem]/unit:col-span-2 @min-[27rem]/unit:col-span-1">
                Hero name
                <input
                  type="text"
                  autoComplete="off"
                  list={listId}
                  className={field}
                  value={hero.hero_name}
                  {...invalid('hero_name')}
                  onChange={(event) =>
                    update({ ...hero, hero_name: event.currentTarget.value })
                  }
                />
              </label>
              <label className="min-w-0">
                Rank
                <select
                  className={menu}
                  value={hero.min_rank ?? ''}
                  onChange={(event) => {
                    const next = event.currentTarget.value
                    update({
                      ...hero,
                      min_rank: next || null,
                      min_rank_index: getRankIndexFromName(next)
                    })
                  }}
                >
                  <option value="">No minimum</option>
                  {hero.min_rank && !RANK_NAMES.includes(hero.min_rank) && (
                    <option>{hero.min_rank}</option>
                  )}
                  {RANK_NAMES.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="min-w-0">
                Rarity
                <select
                  className={menu}
                  value={hero.min_rarity ?? ''}
                  onChange={(event) =>
                    update({
                      ...hero,
                      min_rarity: event.currentTarget.value || null
                    })
                  }
                >
                  <option value="">No minimum</option>
                  {hero.min_rarity &&
                    !RARITY_OPTIONS.includes(hero.min_rarity) && (
                      <option>{hero.min_rarity}</option>
                    )}
                  {RARITY_OPTIONS.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2 @min-[17rem]/unit:grid-cols-4">
              {levelFields.map(({ key, label, max }) => (
                <label key={key} className="min-w-0">
                  {label}
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={max === null ? 'None' : '0–' + max}
                    className={field + ' tabular-nums'}
                    value={hero[key]}
                    {...invalid(key)}
                    onChange={(event) =>
                      update({ ...hero, [key]: event.currentTarget.value })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="grid min-w-0 grid-cols-1 items-end gap-2 @min-[27rem]/unit:grid-cols-[1fr_auto]">
              <label className="min-w-0">
                Hero notes
                <textarea
                  rows={2}
                  className={field + ' block resize-y py-2'}
                  value={hero.notes ?? ''}
                  onChange={(event) =>
                    update({
                      ...hero,
                      notes: event.currentTarget.value || null
                    })
                  }
                />
              </label>
              <button
                type="button"
                onClick={remove}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg)"
              >
                <Trash2 className="size-4" aria-hidden />
                Remove hero
              </button>
            </div>
          </div>
        )}
      </div>
      {error && (
        <p
          role="status"
          id={id + '-error'}
          className="px-2 pb-2 text-sm font-semibold text-primary-wh40k"
        >
          {error.message}
        </p>
      )}
    </li>
  )
}
