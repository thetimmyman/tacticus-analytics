'use client'
import { useRef, useState } from 'react'
import { Plus, Search, X } from 'lucide-react'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogTrigger,
  RadixDialogTitle,
  RadixDialogDescription
} from '@tacticus/ui-kit/radix-dialog'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import { TIER_LABELS, type HeroMappingInfo } from '../guild-teams-shared'
import { TeamPortrait } from './TeamPortrait'

interface CustomTeamBuilderProps {
  customHeroes: RaidTeamHero[]
  onHeroesChange: (heroes: RaidTeamHero[]) => void
  heroMappings: Record<string, HeroMappingInfo>
}

const tiers = ['core', 'secondary', 'tertiary'] as const
const weights = ['Full weight', 'Half weight', 'One-third weight']

function AddHero({
  tier,
  available,
  select,
  register
}: {
  tier: RaidTeamHero['tier']
  available: HeroMappingInfo[]
  select: (hero: RaidTeamHero) => void
  register: (node: HTMLButtonElement | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  function choose(hero: HeroMappingInfo) {
    select({
      tier,
      displayName: hero.display_name ?? hero.unit_id,
      unitId: hero.unit_id
    })
    setOpen(false)
    setQuery('')
  }
  const needle = query.trim().toLowerCase()
  const matches = available.filter(
    (h) =>
      h.display_name?.toLowerCase().includes(needle) ||
      h.unit_id.toLowerCase().includes(needle)
  )
  return (
    <RadixDialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        setQuery('')
      }}
    >
      <RadixDialogTrigger
        ref={register}
        type="button"
        aria-label={'Add Hero to ' + TIER_LABELS[tier]}
        className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--card-border) px-2.5 text-sm font-semibold hover:bg-(--hover-bg)"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        Add Hero
      </RadixDialogTrigger>
      <RadixDialogContent
        className="flex max-h-[min(42rem,calc(100dvh-2rem))] flex-col gap-3 overflow-hidden"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          search.current?.focus()
        }}
      >
        <div className="mr-9 shrink-0">
          <RadixDialogTitle>Add Hero to {TIER_LABELS[tier]}</RadixDialogTitle>
          <RadixDialogDescription>
            Characters already on this team are hidden.
          </RadixDialogDescription>
        </div>
        <div className="relative min-w-0 shrink-0">
          <Search
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
            aria-hidden
          />
          <input
            ref={search}
            type="search"
            aria-label="Search available heroes"
            placeholder="Search characters"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.nativeEvent.isComposing &&
                matches.length === 1 &&
                matches[0]
              )
                choose(matches[0])
            }}
            className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--input-bg) pr-3 pl-9 text-base placeholder:text-secondary-wh40k"
          />
        </div>
        <p role="status" className="text-xs text-secondary-wh40k">
          {matches.length
            ? matches.length + ' available'
            : available.length
              ? 'No matches. Try a shorter name.'
              : 'All available characters are already on this team.'}
        </p>
        <ul className="grid min-h-0 grid-cols-1 gap-1 overflow-y-auto overscroll-contain p-1 sm:grid-cols-2">
          {matches.map((hero) => {
            const name = hero.display_name ?? hero.unit_id
            return (
              <li key={hero.unit_id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => choose(hero)}
                  className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg p-1.5 text-left text-sm font-semibold hover:bg-(--hover-bg)"
                >
                  <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                  <TeamPortrait
                    unitId={hero.unit_id}
                    name={name}
                    icon={hero.web_icon_url}
                    className="order-first size-10"
                  />
                  <Plus
                    className="size-4 shrink-0 text-secondary-wh40k"
                    aria-hidden
                  />
                </button>
              </li>
            )
          })}
        </ul>
      </RadixDialogContent>
    </RadixDialog>
  )
}

export function CustomTeamBuilder({
  customHeroes,
  onHeroesChange,
  heroMappings
}: CustomTeamBuilderProps) {
  const addButtons = useRef(new Map<string, HTMLButtonElement>())
  const used = new Set(customHeroes.map((h) => h.unitId))
  const available = Object.values(heroMappings)
    .filter((h) => !used.has(h.unit_id))
    .sort((a, b) =>
      (a.display_name ?? a.unit_id).localeCompare(b.display_name ?? b.unit_id)
    )
  const [notice, setNotice] = useState('')
  function focusTier(tier: string) {
    addButtons.current.get(tier)?.focus()
  }
  function add(hero: RaidTeamHero) {
    onHeroesChange([...customHeroes, hero])
    setNotice(
      'Added ' + hero.displayName + ' to ' + TIER_LABELS[hero.tier] + '.'
    )
  }
  function remove(hero: RaidTeamHero) {
    onHeroesChange(customHeroes.filter((h) => h.unitId !== hero.unitId))
    setNotice('Removed ' + hero.displayName + '.')
    focusTier(hero.tier)
  }
  function move(hero: RaidTeamHero, tier: string) {
    const next = tiers.find((value) => value === tier)
    if (!next) return
    onHeroesChange(
      customHeroes.map((h) =>
        h.unitId === hero.unitId ? { ...hero, tier: next } : h
      )
    )
    setNotice('Moved ' + hero.displayName + ' to ' + TIER_LABELS[next] + '.')
    focusTier(next)
  }
  return (
    <section className="min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-base font-semibold">Build Your Team</h2>
        <span role="status" className="text-xs text-secondary-wh40k">
          {customHeroes.length} selected
          <span className="sr-only">. {notice}</span>
        </span>
      </div>
      <div className="grid min-w-0 gap-2 lg:grid-cols-3">
        {tiers.map((tier, index) => {
          const group = customHeroes.filter((hero) => hero.tier === tier)
          return (
            <div
              key={tier}
              className="min-w-0 rounded-lg border border-(--card-border) p-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div>
                  <h3 className="text-sm font-semibold">{TIER_LABELS[tier]}</h3>
                  <p className="text-xs text-secondary-wh40k">
                    {weights[index]}
                  </p>
                </div>
                <AddHero
                  tier={tier}
                  available={available}
                  select={add}
                  register={(node) => {
                    if (node) addButtons.current.set(tier, node)
                    else addButtons.current.delete(tier)
                  }}
                />
              </div>
              {group.length > 0 && (
                <ul className="mt-2 grid gap-2">
                  {group.map((hero) => (
                    <li
                      key={hero.unitId}
                      className="grid min-w-0 grid-cols-[auto_1fr_auto] items-center gap-x-2 border-t border-(--card-border) pt-2"
                    >
                      <TeamPortrait
                        unitId={hero.unitId}
                        name={hero.displayName}
                        icon={heroMappings[hero.unitId]?.web_icon_url}
                      />
                      <div className="min-w-0">
                        <div className="mb-1 text-sm font-semibold wrap-anywhere">
                          {hero.displayName}
                        </div>
                        <select
                          className="min-h-11 w-full rounded-md border border-(--card-border) bg-(--dropdown-bg-solid) pl-1.5 text-sm"
                          aria-label={'Tier for ' + hero.displayName}
                          value={tier}
                          onChange={(event) =>
                            move(hero, event.currentTarget.value)
                          }
                        >
                          {tiers.map((t) => (
                            <option key={t} value={t}>
                              {TIER_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="grid size-11 place-items-center rounded-lg hover:bg-(--hover-bg)"
                        aria-label={'Remove ' + hero.displayName}
                        onClick={() => remove(hero)}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
