import { useId, useState } from 'react'
import Link from 'next/link'
import { Check, ArrowRight } from 'lucide-react'
import { Button, DataTable, Stat } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { LineupPortrait } from './LineupPortrait'
import { lineupEntries } from './war-shared'
import { rate, splitTeams, terms, type Side, type Team } from './combinations'
import type { Unit } from '../_types'

const digits = new Intl.NumberFormat('en-US')

function Heroes({ units, label }: { units: Unit[]; label: string }) {
  return (
    <section className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold">{label}</h3>
      {units.length === 0 ? (
        <p className="text-sm text-secondary-wh40k">None</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-1.5">
          {lineupEntries(units).map(({ unit, key }) => (
            <div className="flex min-w-0 items-center gap-2" key={key}>
              <span className="w-8 shrink-0 sm:w-10">
                <LineupPortrait unit={unit} details />
              </span>
              <span className="text-xs font-medium wrap-anywhere sm:text-sm">
                {unit.name}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
function Comparison({
  left,
  right,
  side
}: {
  left: Team
  right: Team
  side: Side
}) {
  const names = terms(side)
  const groups = splitTeams(left, right)
  const rows = [
    { name: names.rate, a: rate(left.winRate), b: rate(right.winRate) },
    { name: 'Uses', a: digits.format(left.uses), b: digits.format(right.uses) },
    {
      name: names.won,
      a: digits.format(left.wins),
      b: digits.format(right.wins)
    },
    {
      name: names.lost,
      a: digits.format(left.uses - left.wins),
      b: digits.format(right.uses - right.wins)
    }
  ]
  return (
    <>
      <DataTable
        aria-label="Team records"
        rows={rows}
        rowKey={(row) => row.name}
        density="compact"
        tableClassName="table-fixed text-sm [&_td]:px-1! [&_th]:px-1! [&_td]:wrap-anywhere [&_th]:whitespace-normal!"
        columns={[
          {
            key: 'name',
            header: 'Record',
            render: (row) => row.name,
            sortable: false,
            rowHeader: true
          },
          {
            key: 'a',
            header: 'Pinned',
            render: (row) => (
              <span className="font-semibold tabular-nums">{row.a}</span>
            ),
            sortable: false,
            align: 'right'
          },
          {
            key: 'b',
            header: 'Selected',
            render: (row) => (
              <span className="font-semibold tabular-nums">{row.b}</span>
            ),
            sortable: false,
            align: 'right'
          }
        ]}
      />
      <div className="grid grid-cols-2 gap-3">
        <Heroes units={groups.left} label="Pinned only" />
        <Heroes units={groups.right} label="Selected only" />
      </div>
      <div className="border-t border-(--card-border) pt-3">
        <Heroes
          units={groups.shared}
          label={'Shared heroes · ' + groups.shared.length}
        />
      </div>
      <p className="text-xs text-secondary-wh40k">
        Compare the number of uses alongside each rate. The teams may have faced
        different opponents.
      </p>
    </>
  )
}

function HeroSearch({
  units,
  find
}: {
  units: Unit[]
  find: (names: string) => void
}) {
  const [selected, choose] = useState<string[]>([])
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Find other teams</legend>
      <p className="text-xs text-secondary-wh40k">
        Select the heroes you want to keep together.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {lineupEntries(units).map(({ unit, key }) => {
          const included = selected.includes(unit.name)
          return (
            <button
              key={key}
              type="button"
              aria-pressed={included}
              onClick={() =>
                choose(
                  included
                    ? selected.filter((name) => name !== unit.name)
                    : [...selected, unit.name]
                )
              }
              className={
                'relative flex min-h-11 min-w-0 items-center gap-2 rounded-lg border p-1.5 text-left text-xs font-medium hover:bg-(--hover-bg) sm:text-sm ' +
                (included
                  ? 'border-(--accent) bg-(--hover-bg) ring-1 ring-inset ring-(--accent)'
                  : 'border-(--card-border)')
              }
            >
              <span className="relative w-8 shrink-0">
                <LineupPortrait unit={unit} details />
                {included && (
                  <span className="absolute -right-1 -bottom-1 rounded-full bg-accent-wh40k p-0.5 text-on-accent-wh40k">
                    <Check aria-hidden className="size-3.5" />
                  </span>
                )}
              </span>
              <span className="min-w-0 wrap-anywhere">{unit.name}</span>
            </button>
          )
        })}
      </div>
      {selected.length > 0 && (
        <Button
          type="button"
          className="min-h-11 w-full text-sm"
          onClick={() => find(selected.join(', '))}
        >
          Find teams with {selected.length}{' '}
          {selected.length === 1 ? 'hero' : 'heroes'}
        </Button>
      )}
    </fieldset>
  )
}

function Detail({
  team,
  side,
  find,
  fullLineups
}: {
  team: Team
  side: Side
  find: (names: string) => void
  fullLineups: string
}) {
  const names = terms(side)
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat size="lg" label={names.rate} value={rate(team.winRate)} />
        <Stat size="lg" label="Uses" value={digits.format(team.uses)} />
        <Stat size="lg" label={names.won} value={digits.format(team.wins)} />
        <Stat
          size="lg"
          label={names.lost}
          value={digits.format(team.uses - team.wins)}
        />
      </div>
      {team.units.length === 5 ? (
        <HeroSearch units={team.units} find={find} />
      ) : (
        <>
          <Heroes units={team.units} label="Core heroes" />
          <Link
            href={fullLineups}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-(--card-border) text-sm font-semibold hover:bg-(--hover-bg)"
          >
            Find full lineups <ArrowRight aria-hidden className="size-4" />
          </Link>
        </>
      )}
      {team.units.length < 5 && (
        <section className="border-t border-(--card-border) pt-3">
          <h3 className="font-semibold">Flex options</h3>
          {team.flex.length ? (
            <>
              <p className="mt-1 text-xs text-secondary-wh40k">
                Up to five partners, ordered by use. The same battle can include
                several partners.
              </p>
              <ul className="mt-1 divide-y divide-(--card-border)">
                {team.flex.map((item) => (
                  <li
                    className="flex flex-wrap items-center gap-2 py-2 text-sm tabular-nums"
                    key={item.unit.id}
                  >
                    <span className="w-9">
                      <LineupPortrait unit={item.unit} details />
                    </span>
                    <div className="min-w-0 flex-1 basis-24">
                      <p className="font-semibold wrap-anywhere">
                        {item.unit.name}
                      </p>
                      <p className="text-xs text-secondary-wh40k">
                        {digits.format(item.uses)}{' '}
                        {item.uses === 1 ? 'use' : 'uses'} ·{' '}
                        {rate(item.frequency)} of total
                      </p>
                    </div>
                    <div className="ml-auto text-right">
                      <span className="text-xs text-secondary-wh40k">
                        {names.rate}
                      </span>
                      <strong className="block">
                        {item.winRate == null ? '—' : rate(item.winRate)}
                      </strong>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-sm text-secondary-wh40k">
              No partners recorded for this group.
            </p>
          )}
        </section>
      )}
    </>
  )
}

export function CompareCombinations({
  team,
  reference,
  side,
  period,
  find,
  fullLineups,
  close,
  pin
}: {
  team: Team
  reference?: Team
  side: Side
  period: string
  find: (names: string) => void
  fullLineups: string
  close: () => void
  pin?: () => void
}) {
  const id = useId()
  return (
    <ModalShell
      size="md"
      titleId={id}
      descriptionId={id + '-period'}
      onClose={close}
      closeLabel={reference ? 'Close comparison' : 'Close details'}
      contentClassName="space-y-3! p-3! sm:p-5!"
    >
      <div>
        <h2 id={id} className="font-bold text-lg">
          {reference ? 'Compare teams' : 'Team details'}
        </h2>
        <p id={id + '-period'} className="text-xs text-secondary-wh40k">
          {terms(side).side} · {period}
        </p>
      </div>
      {reference ? (
        <Comparison side={side} left={reference} right={team} />
      ) : (
        <Detail team={team} side={side} find={find} fullLineups={fullLineups} />
      )}
      {pin && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full text-sm"
          onClick={pin}
        >
          Pin for comparison
        </Button>
      )}
    </ModalShell>
  )
}
