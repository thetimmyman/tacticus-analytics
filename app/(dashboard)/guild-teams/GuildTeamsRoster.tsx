'use client'
import { useState } from 'react'
import { ChevronDown, ArrowUpRight } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@tacticus/ui-kit'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import { MemberName } from '@/app/components/ui/MemberName'
import { PlayerLink } from '@/app/components/ui/PlayerLink'
import type { TeamRow, TeamOrder } from './team-rows'
import { TIER_LABELS, type HeroMappingInfo } from './guild-teams-shared'
import { TeamPortrait } from './components/TeamPortrait'
import { HeroRosterCell } from './components/HeroRosterCell'
import { TeamResources } from './TeamResources'

interface RosterViewProps {
  guild: string
  local: boolean
  heroes: RaidTeamHero[]
  catalog: Record<string, HeroMappingInfo>
  selected: Set<string> | null
  order: TeamOrder
  sort: (next: TeamOrder) => void
  rows: TeamRow[]
  wide: boolean
}

function TeamScore({ member, local }: { member: TeamRow; local: boolean }) {
  return (
    <span className="inline-flex shrink-0 flex-col items-end gap-0.5 text-xs tabular-nums text-secondary-wh40k">
      {local ? (
        <span
          data-testid="local-team-score"
          className="font-semibold text-primary-wh40k"
        >
          Team score: {member.score}
        </span>
      ) : (
        <span className="text-sm font-semibold text-primary-wh40k">
          <span className="sr-only">Team score </span>
          {member.hasScore ? member.score.toLocaleString('en-US') : '—'}
        </span>
      )}
      {member.coreTotal > 0 && (
        <span>
          {member.coreCount}/{member.coreTotal} core
        </span>
      )}
    </span>
  )
}

function MemberRoster({ row, view }: { row: TeamRow; view: RosterViewProps }) {
  const { local, catalog, heroes, guild, selected, order } = view
  const [open, setOpen] = useState(local)
  const focusHero = heroes.find((hero) => hero.unitId === order.key)
  const focus = focusHero && row.roster.get(focusHero.unitId)
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) text-primary-wh40k open:border-(--accent)"
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2.5 hover:bg-(--hover-bg) [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
          <span className="block text-sm font-semibold wrap-anywhere sm:min-w-38">
            <MemberName value={row.name} />
          </span>
          {!local && <TeamResources info={row.tokens} />}
          {focusHero && (
            <span className="mt-0.5 block text-xs wrap-anywhere text-secondary-wh40k sm:basis-full">
              {catalog[focusHero.unitId]?.display_name ?? focusHero.displayName}{' '}
              ·{' '}
              {focus?.stars != null
                ? (focus.rank_name ?? focus.rarity ?? 'Reported')
                : 'No data'}
            </span>
          )}
        </span>
        <TeamScore member={row} local={local} />
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 group-open:rotate-180"
        />
      </summary>
      {open && (
        <div className="space-y-2 border-t border-(--card-border) px-2.5 py-2">
          {!local && (
            <PlayerLink
              playerName={row.name}
              hideWhenUnavailable
              guild={guild}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm font-semibold"
            >
              Player report
              <ArrowUpRight className="size-4" aria-hidden />
            </PlayerLink>
          )}
          {(['core', 'secondary', 'tertiary'] as const).map((tier) => {
            const group = heroes.filter((h) => h.tier === tier)
            return group.length > 0 ? (
              <div key={tier}>
                <h3 className="mb-1 text-sm font-semibold">
                  {TIER_LABELS[tier]}
                </h3>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(min(7rem,100%),1fr))]">
                  {group.map((hero) => {
                    const mapping = catalog[hero.unitId]
                    const name = mapping?.display_name ?? hero.displayName
                    const current = row.roster.get(hero.unitId)
                    return (
                      <li
                        key={hero.unitId}
                        className="flex min-w-0 items-center gap-2 rounded-lg border border-(--card-border) px-2 py-1.5 text-xs sm:max-w-72 sm:flex-col sm:gap-1 sm:text-center"
                      >
                        <TeamPortrait
                          unitId={hero.unitId}
                          name={name}
                          icon={mapping?.web_icon_url}
                        />
                        <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere sm:flex sm:items-center sm:justify-center sm:gap-1 sm:flex-col">
                          {name}
                          <span
                            className="block text-xs font-normal text-secondary-wh40k sm:hidden"
                            aria-hidden
                          >
                            {current?.rank_name || current?.rarity}
                          </span>
                          {selected && !selected.has(hero.unitId) && (
                            <span className="block text-xs font-normal text-secondary-wh40k">
                              Excluded
                            </span>
                          )}
                        </span>
                        <HeroRosterCell
                          compact
                          data={current ?? null}
                          isMow={
                            (
                              current?.category ?? mapping?.category
                            )?.toLowerCase() === 'mow'
                          }
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null
          })}
        </div>
      )}
    </details>
  )
}

export function GuildTeamsRoster(props: RosterViewProps) {
  const { guild, local, heroes, catalog, selected, sort, order, rows, wide } =
    props
  if (!wide)
    return (
      <div className="grid min-w-0 items-start gap-2">
        {rows.map((row) => (
          <MemberRoster key={row.name} row={row} view={props} />
        ))}
      </div>
    )
  const columns: DataTableColumn<TeamRow>[] = [
    {
      key: 'name',
      header: 'Player',
      className: 'min-w-44 max-w-52 whitespace-normal',
      render: (row) => (
        <div className="w-40 min-w-0 text-sm font-semibold wrap-anywhere text-primary-wh40k">
          {local ? (
            <MemberName value={row.name} />
          ) : (
            <PlayerLink
              playerName={row.name}
              guild={guild}
              className="inline-flex min-h-11 items-center rounded-md text-left wrap-anywhere"
            />
          )}
          {!local && <TeamResources info={row.tokens} />}
        </div>
      )
    },
    {
      key: 'team_score',
      header: 'Team score',
      className: 'min-w-24',
      align: 'right',
      render: (row) => <TeamScore member={row} local={local} />
    },
    ...heroes.map((hero): DataTableColumn<TeamRow> => {
      const mapping = catalog[hero.unitId]
      const name = mapping?.display_name ?? hero.displayName
      const excluded = selected && !selected.has(hero.unitId)
      const label = TIER_LABELS[hero.tier] + (excluded ? ' · Excluded' : '')
      return {
        key: hero.unitId,
        sortLabel: label + ' ' + name,
        headerTitle: 'Sort by ' + name + ' · ' + label,
        header: (
          <span className="flex min-w-0 flex-col items-center gap-1 text-center leading-tight whitespace-normal">
            <span className="text-xs font-normal">{label} </span>
            <TeamPortrait
              name={name}
              unitId={hero.unitId}
              icon={mapping?.web_icon_url}
              className={'size-10 ' + (excluded ? 'grayscale' : '')}
            />
            <span className="min-w-0 wrap-anywhere">{name}</span>
          </span>
        ),
        headerClassName:
          '[&>button]:min-h-32 [&>button]:relative [&>button]:px-1! [&>button>svg]:absolute [&>button>svg]:right-1',
        className:
          'min-w-28 max-w-32 border-l border-(--card-border) ' +
          (order.key === hero.unitId
            ? '[&:is(td)]:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]'
            : ''),
        align: 'center',
        render: (row) => {
          const entry = row.roster.get(hero.unitId)
          return (
            <HeroRosterCell
              data={entry ?? null}
              isMow={
                (entry?.category ?? mapping?.category)?.toLowerCase() === 'mow'
              }
            />
          )
        }
      }
    })
  ]
  return (
    <DataTable<TeamRow>
      rows={rows}
      rowKey={(row) => row.name}
      columns={columns}
      stickyHeader
      density="compact"
      sort={order}
      onSortChange={sort}
      externallySorted
      maxHeight="min(76dvh,60rem)"
      className="bg-(--card-bg)"
    />
  )
}
