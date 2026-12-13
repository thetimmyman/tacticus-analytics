'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Panel, SegmentedToggle, Skeleton } from '@tacticus/ui-kit'
import { Cog, Pencil, Plus, Shield, Swords } from 'lucide-react'
import { useHeroMappings, type WarLineup } from '../_hooks/useWarLineups'
import { WarReadNotice } from '../_components/WarReadNotice'
import LineupEditor from '../_components/LineupEditor'
import {
  firstAvailableSlot,
  lineupChoices,
  lookupChoice,
  sideNames,
  slotLimits,
  type LineupType,
  type TeamChoices
} from '../_components/lineup-editor-model'
import { LineupPortrait } from '../_components/LineupPortrait'
import { listTeams, type TeamOwner } from '../_components/lineup-storage'

function TeamCard({
  team,
  choices,
  disabled,
  open
}: {
  team: WarLineup
  choices: TeamChoices
  disabled: boolean
  open: () => void
}) {
  const description = useId()
  const heroes = team.heroes.map((id) => lookupChoice(choices, id))
  const machine = team.machine_of_war
    ? lookupChoice(choices, team.machine_of_war)
    : undefined
  const Icon = team.lineup_type === 'defensive' ? Shield : Swords
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      disabled={disabled}
      aria-describedby={description}
      onClick={open}
      className="flex h-full min-h-11 w-full min-w-0 flex-col gap-2.5 rounded-xl border border-(--card-border) bg-linear-to-b from-(--bg-secondary) to-(--card-bg) p-3 text-left hover:border-(--accent) hover:shadow-sm"
    >
      <span className="flex w-full min-w-0 items-center gap-2">
        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-(--card-border) px-1.5 py-1 text-xs font-semibold tabular-nums">
          <Icon aria-hidden className="size-4" />
          <span className="sr-only">Edit {sideNames[team.lineup_type]} </span>
          {team.slot_number}
        </span>
        <span className="min-w-0 flex-1 text-base leading-snug font-semibold wrap-anywhere">
          {team.lineup_name}
        </span>
        <Pencil aria-hidden className="size-4 shrink-0 text-secondary-wh40k" />
      </span>
      <span id={description} hidden>
        {heroes
          .map((h) => h.name)
          .filter(Boolean)
          .join(', ')}
      </span>
      <span className="grid w-full max-w-[27rem] grid-cols-6 items-center gap-1.5">
        {Array.from({ length: 5 }, (_, i) =>
          heroes[i] ? (
            <LineupPortrait key={i} unit={heroes[i]} />
          ) : (
            <span
              key={i}
              aria-hidden
              className="flex aspect-[190/247] items-center justify-center rounded-md border border-dashed border-(--card-border) text-xs text-secondary-wh40k"
            >
              {i + 1}
            </span>
          )
        )}
        {machine ? (
          <LineupPortrait unit={machine} />
        ) : (
          <span className="flex aspect-[190/247] items-center justify-center rounded-md border border-dashed border-(--card-border)">
            <Cog className="size-4 text-secondary-wh40k" aria-hidden />
          </span>
        )}
      </span>
      <span className="text-xs wrap-anywhere text-secondary-wh40k">
        {heroes.length} of 5 heroes · {machine?.name || 'No machine'}
      </span>
      {team.notes && (
        <span className="line-clamp-2 w-full border-t border-(--card-border) pt-2 text-sm whitespace-pre-line wrap-anywhere">
          {team.notes}
        </span>
      )}
    </button>
  )
}

export default function MyLineups(owner: TeamOwner) {
  const client = useQueryClient()
  const key = ['war-lineups', owner.guildCode, owner.userId]
  const teams = useQuery({
    queryKey: key,
    queryFn: () => listTeams(owner),
    retry: false,
    staleTime: 30000
  })
  const catalog = useHeroMappings()
  const choices = useMemo(() => lineupChoices(catalog.data, []), [catalog.data])
  const [side, choose] = useState<LineupType>('defensive')
  const [edit, open] = useState<{ slot: number; team?: WarLineup }>()
  const [notice, tell] = useState('')
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (notice && document.activeElement === document.body)
      status.current?.focus()
  }, [notice])
  const all = teams.data ?? []
  const rows = all.filter((t) => t.lineup_type === side)
  const next = firstAvailableSlot(rows, side)
  const editable = !!teams.data && !teams.error
  function select(slot: number, team?: WarLineup) {
    if (!editable) return
    tell('')
    open({ slot, team })
  }
  async function saved(result: WarLineup | null) {
    if (!edit) return
    await client.cancelQueries({ queryKey: key })
    client.setQueryData<WarLineup[]>(key, (previous) => {
      const others = (previous ?? all).filter(
        (t) => t.lineup_type !== side || t.slot_number !== edit.slot
      )
      return result
        ? [...others, result].sort((a, b) => a.slot_number - b.slot_number)
        : others
    })
    open(undefined)
    tell(
      result
        ? result.lineup_name + ' saved.'
        : (edit.team?.lineup_name ?? 'Lineup') + ' deleted.'
    )
  }
  return (
    <div className="space-y-(--kit-gap)">
      {teams.error && (
        <WarReadNotice
          area="personal lineups"
          stale={!!teams.data}
          busy={teams.isFetching}
          retry={() => void teams.refetch()}
        />
      )}
      <Panel
        title="Personal teams"
        headingLevel={2}
        meta="Only you can see these lineups."
        className="[&>div:first-child]:items-center"
        actions={
          <SegmentedToggle<LineupType>
            label="Lineup type"
            value={side}
            onChange={(v) => {
              choose(v)
              tell('')
            }}
            options={(['defensive', 'offensive'] as const).map((kind) => ({
              value: kind,
              label:
                sideNames[kind] +
                (teams.data
                  ? ' ' +
                    all.filter((t) => t.lineup_type === kind).length +
                    '/' +
                    slotLimits[kind]
                  : '')
            }))}
            className="w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-4 sm:[&_button]:text-sm"
          />
        }
      >
        {teams.isLoading && (
          <div role="status">
            <span className="sr-only">Loading lineups…</span>
            <Skeleton className="h-44 rounded-xl" />
          </div>
        )}
        {teams.data && (
          <>
            <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
              <p
                ref={status}
                role="status"
                tabIndex={-1}
                className="min-w-0 flex-1 basis-36 text-sm wrap-anywhere"
              >
                {notice ||
                  (next
                    ? rows.length
                      ? 'Select a team to edit it.'
                      : 'Create your first ' +
                        (side === 'defensive' ? 'defense' : 'offense') +
                        ' lineup.'
                    : 'All ' +
                      slotLimits[side] +
                      ' slots are in use. Select a team to edit it.')}
              </p>
              {next && (
                <Button
                  type="button"
                  className="min-h-11 gap-1.5 text-sm"
                  aria-haspopup="dialog"
                  disabled={!editable}
                  onClick={() => select(next)}
                >
                  <Plus aria-hidden className="size-4" /> New lineup
                </Button>
              )}
            </div>
            {rows.length > 0 && (
              <ul
                aria-label={sideNames[side] + ' lineups'}
                className="grid gap-(--kit-gap) sm:grid-cols-2 min-[84rem]:grid-cols-3"
              >
                {rows.map((team) => (
                  <li key={team.id} className="min-w-0">
                    <TeamCard
                      team={team}
                      choices={choices}
                      disabled={!editable}
                      open={() => select(team.slot_number, team)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Panel>
      {edit && (
        <LineupEditor
          owner={owner}
          side={side}
          slot={edit.slot}
          team={edit.team}
          catalog={catalog.data}
          loading={catalog.isLoading}
          close={() => open(undefined)}
          saved={saved}
          reload={async () => {
            const refreshed = await teams.refetch()
            if (refreshed.error) throw new Error('Reload unavailable')
            open(undefined)
            tell('Latest lineups loaded.')
          }}
        />
      )}
    </div>
  )
}
