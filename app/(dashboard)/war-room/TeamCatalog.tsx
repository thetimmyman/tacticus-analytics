'use client'
import { useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button, SegmentedToggle } from '@tacticus/ui-kit'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import type { HeroCatalog } from '@/app/lib/catalogs'
import { MAX_CORE_HEROES, MAX_HEROES } from '@/app/lib/war/personal-teams'
import { LineupChoiceList } from '../wars/_components/LineupPicker'
import { LineupPortrait } from '../wars/_components/LineupPortrait'
import type { HeroRole, MetaTeamHero } from './types'

export const input =
  'block min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--input-bg) px-2 text-base font-normal text-primary-wh40k sm:text-sm'

type Props = {
  catalog?: HeroCatalog
  heroes: MetaTeamHero[]
  disabled: boolean
  onChange: (values: MetaTeamHero[]) => void
}
type Group = 'hero' | 'mow'

export function TeamCatalog({
  catalog,
  heroes,
  onChange,
  disabled,
  retry
}: Props & { retry?: () => void }) {
  const [group, select] = useState<Group>('hero')
  const [text, search] = useState('')
  const area = useRef<HTMLDivElement>(null)
  const entries = useMemo(
    () =>
      (catalog?.getAll() ?? []).sort((a, b) =>
        a.displayName.localeCompare(b.displayName)
      ),
    [catalog]
  )
  const q = text.trim().toLowerCase()
  const machines = group === 'mow'
  const items = entries
    .filter(
      (h) =>
        (h.category === 'mow') === machines &&
        (!q ||
          [h.displayName, h.unitId, h.engineId, h.faction, h.alliance].some(
            (s) => s?.toLowerCase().includes(q)
          ))
    )
    .map((h) => ({
      id: h.unitId,
      name: h.displayName,
      heroMapping: {
        unit_id: h.unitId,
        display_name: h.displayName,
        web_icon_url: h.iconUrl || null,
        category: h.category
      }
    }))
  const ids = heroes.map(
    (h) => resolveHeroPortrait(h.unitId, catalog).hero?.unitId ?? h.unitId
  )
  const full = heroes.length >= MAX_HEROES
  function pick(id: string) {
    if (disabled) return
    if (ids.includes(id)) {
      onChange(heroes.filter((_, i) => ids[i] !== id))
      return
    }
    if (full) return
    const core = heroes.filter((h) => h.role === 'core').length
    onChange([
      ...heroes,
      {
        unitId: id,
        role: machines ? 'mow' : core < MAX_CORE_HEROES ? 'core' : 'flex'
      }
    ])
  }
  function filter(value: string) {
    search(value)
    if (area.current) area.current.scrollTop = 0
  }
  return (
    <>
      <div className="space-y-1.5 px-3 pt-2.5 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <SegmentedToggle<Group>
            label="Catalog"
            className="flex w-full shrink-0 [&_button]:min-h-11 [&_button]:px-2 sm:w-auto sm:[&_button]:text-sm"
            value={group}
            options={[
              { value: 'hero', label: 'Heroes' },
              { value: 'mow', label: 'Machines' }
            ]}
            onChange={(value) => {
              select(value)
              filter('')
            }}
            disabled={disabled}
          />
          <input
            aria-label={machines ? 'Find a machine' : 'Find a hero'}
            type="search"
            className={input + ' flex-1 basis-40 w-full'}
            placeholder={machines ? 'Find a machine' : 'Name or faction'}
            value={text}
            disabled={disabled}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                area.current
                  ?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
                  ?.focus()
              }
              if (e.key === 'Escape' && text) {
                e.preventDefault()
                filter('')
              }
            }}
          />
        </div>
        <p role="status" className="text-xs tabular-nums text-secondary-wh40k">
          {heroes.length} / {MAX_HEROES} selected ·{' '}
          {full ? 'Remove a unit to add another.' : items.length + ' matches'}
        </p>
      </div>
      <div
        ref={area}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain [@media(max-height:34rem)]:flex-none [@media(max-height:34rem)]:overflow-visible px-2 pt-1 pb-2 sm:px-3"
      >
        {items.length ? (
          <LineupChoiceList
            compact
            kind={machines ? 'Machine' : 'Hero'}
            disabled={disabled}
            limit={MAX_HEROES}
            items={items}
            chosen={ids}
            onPick={pick}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 px-1 py-6 text-center text-sm">
            {!entries.length ? (
              <>
                {' '}
                {retry ? 'Catalog unavailable.' : 'Loading the catalog…'}{' '}
                {retry && (
                  <Button
                    type="button"
                    className="min-h-11 text-sm"
                    variant="outline"
                    onClick={retry}
                  >
                    Retry catalog
                  </Button>
                )}
              </>
            ) : (
              <>
                {' '}
                {machines
                  ? 'No matching machines.'
                  : 'No matching heroes.'}{' '}
                {text && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-sm"
                    onClick={() => filter('')}
                  >
                    Clear search
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  )
}

export function TeamSelection({
  catalog,
  heroes,
  onChange,
  disabled,
  personal
}: Props & { personal: boolean }) {
  const list = useRef<HTMLUListElement>(null)
  const count = heroes.filter((h) => h.role === 'core').length
  function remove(index: number) {
    if (disabled) return
    const row = list.current?.children[index]
    const next = row?.nextElementSibling ?? row?.previousElementSibling
    const focus = next?.querySelector('button') ?? list.current
    onChange(heroes.filter((_, i) => index !== i))
    focus?.focus()
  }
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <h3 className="text-sm font-semibold">
          Lineup{' '}
          <span className="text-xs font-normal tabular-nums text-secondary-wh40k">
            {heroes.length} / {MAX_HEROES}
          </span>
        </h3>
        <span className="text-xs tabular-nums text-secondary-wh40k">
          {count} core · {heroes.filter((h) => h.role === 'flex').length} flex ·{' '}
          {heroes.filter((h) => h.role === 'mow').length} MoW
        </span>
      </div>
      <p className="text-xs text-secondary-wh40k">
        {personal
          ? 'Core heroes form the team. Use flex for alternatives.'
          : 'Readiness checks up to five heroes, starting with core and filling open slots with your best flex picks.'}
      </p>
      {count > MAX_CORE_HEROES && (
        <p role="status" className="text-sm font-medium">
          Only five core heroes can count toward readiness.
        </p>
      )}
      <ul
        ref={list}
        aria-label="Selected units"
        tabIndex={-1}
        className="divide-y divide-(--card-border) rounded-md"
      >
        {!heroes.length && (
          <li className="rounded-lg border border-dashed border-(--card-border) p-3 text-center text-sm text-secondary-wh40k">
            Choose a hero or machine to start.
          </li>
        )}
        {heroes.map((h, i) => {
          const { hero, displayName, portraitUrl } = resolveHeroPortrait(
            h.unitId,
            catalog
          )
          const machine = hero?.category === 'mow'
          return (
            <li
              key={h.unitId}
              className="flex min-w-0 items-center gap-1 py-1 sm:gap-2"
            >
              <span className="w-9 shrink-0">
                <LineupPortrait
                  unit={{
                    id: hero?.unitId ?? h.unitId,
                    name: displayName,
                    portraitUrl
                  }}
                />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">
                {displayName}
              </span>
              {machine && h.role === 'mow' ? (
                <span className="px-1 text-xs text-secondary-wh40k">
                  Machine
                </span>
              ) : (
                <select
                  className={
                    input +
                    ' w-21 shrink-0 [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]'
                  }
                  aria-label={'Role for ' + displayName}
                  value={h.role}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange(
                      heroes.map((a, j) =>
                        i === j
                          ? { ...a, role: event.target.value as HeroRole }
                          : a
                      )
                    )
                  }
                >
                  <option
                    value="core"
                    disabled={
                      personal && h.role !== 'core' && count >= MAX_CORE_HEROES
                    }
                  >
                    Core
                  </option>
                  <option value="flex">Flex</option>
                  {(h.role === 'mow' || machine || !hero) && (
                    <option value="mow">MoW</option>
                  )}
                </select>
              )}
              <Button
                variant="ghost"
                type="button"
                className="size-11 min-h-11 shrink-0 p-0!"
                disabled={disabled}
                aria-label={'Remove ' + displayName}
                title={'Remove ' + displayName}
                onClick={() => remove(i)}
              >
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
