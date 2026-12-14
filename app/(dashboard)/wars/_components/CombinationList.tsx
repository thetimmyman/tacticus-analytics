import { useId } from 'react'
import { Button, Panel } from '@tacticus/ui-kit'
import { Check, Columns2, ChevronRight } from 'lucide-react'
import { BarMeter } from '@/app/components/ui/BarMeter'
import { rate, terms, type Team, type Side } from './combinations'
import { LineupPortrait } from './LineupPortrait'
import { formatNumber, lineupEntries } from './war-shared'

function Faces({ team }: { team: Team }) {
  const size = team.units.length
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {lineupEntries(team.units).map(({ unit, key }) => (
        <div key={key} className="min-w-0 text-center">
          <LineupPortrait unit={unit} details />
          <p title={unit.name} className="mt-1 truncate text-xs font-medium">
            {unit.name}
          </p>
        </div>
      ))}
      {size < 5 && (
        <div
          className={
            (size === 2 ? 'col-span-3' : 'col-span-2') +
            ' flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-(--card-border) px-1 py-2 text-center text-xs text-secondary-wh40k'
          }
        >
          {team.flex.length ? (
            <>
              <div className="flex justify-center -space-x-1.5" aria-hidden>
                {lineupEntries(team.flex.slice(0, 3).map((f) => f.unit)).map(
                  ({ key, unit }) => (
                    <span
                      key={key}
                      className="w-6 rounded-md ring-2 ring-(--card-bg)"
                    >
                      <LineupPortrait unit={unit} details />
                    </span>
                  )
                )}
              </div>
              <span>
                {team.flex.length} flex{' '}
                {team.flex.length === 1 ? 'option' : 'options'}
              </span>
            </>
          ) : (
            <span>No flex data</span>
          )}
        </div>
      )}
    </div>
  )
}

function TeamCard({
  team,
  position,
  side,
  reference,
  canCompare,
  compare,
  open
}: {
  team: Team
  position: number
  side: Side
  reference?: Team
  canCompare: boolean
  compare: () => void
  open: () => void
}) {
  const names = terms(side)
  const chosen = team.id === reference?.id
  const label = useId()
  const action = team.units.length === 5 ? 'Details' : 'Flex options'
  const good =
    team.wins === 1
      ? side === 'offense'
        ? 'win'
        : 'hold'
      : names.won.toLowerCase()
  const setbacks = team.uses - team.wins
  const bad =
    setbacks === 1
      ? side === 'offense'
        ? 'loss'
        : 'breach'
      : names.lost.toLowerCase()
  return (
    <Panel
      as="article"
      aria-label={'Team ' + position}
      className={
        'min-w-0 [&>div]:space-y-3 ' + (chosen ? 'ring-2 ring-(--accent)' : '')
      }
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs tabular-nums text-secondary-wh40k">
          <div>
            <span className="mr-2 text-sm font-bold text-primary-wh40k">
              #{position}
            </span>
            {formatNumber(team.uses)} {team.uses === 1 ? 'use' : 'uses'}
          </div>
          <div>
            {names.rate}{' '}
            <strong className="ml-1 text-lg tracking-tight text-primary-wh40k">
              {rate(team.winRate)}
            </strong>
          </div>
        </div>
        <BarMeter
          ariaLabel={names.rate + ' for team ' + position}
          value={team.winRate}
          size="xs"
          animate={false}
        />
      </div>
      <div id={label}>
        <Faces team={team} />
      </div>
      <p className="text-xs text-secondary-wh40k tabular-nums">
        <strong className="text-primary-wh40k">
          {formatNumber(team.wins)}
        </strong>{' '}
        {good} ·{' '}
        <strong className="text-primary-wh40k">{formatNumber(setbacks)}</strong>{' '}
        {bad}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 grow gap-1.5 px-2! text-sm"
          aria-label={action + ' for team ' + position}
          aria-describedby={label}
          onClick={open}
        >
          {action}
          <ChevronRight aria-hidden className="size-4" />
        </Button>
        {canCompare && (
          <Button
            type="button"
            variant={chosen ? 'default' : 'outline'}
            className="min-h-11 grow gap-1.5 px-2! text-sm"
            aria-label={
              chosen
                ? 'Pinned team ' + position + ', unpin'
                : 'Compare team ' +
                  position +
                  (reference ? ' with reference' : '')
            }
            aria-describedby={label}
            onClick={compare}
          >
            {chosen ? (
              <Check aria-hidden className="size-4" />
            ) : (
              <Columns2 aria-hidden className="size-4" />
            )}
            {chosen ? 'Pinned' : 'Compare'}
          </Button>
        )}
      </div>
    </Panel>
  )
}

export function CombinationList({
  teams,
  side,
  reference,
  canCompare,
  compare,
  open
}: {
  teams: Team[]
  side: Side
  reference?: Team
  canCompare: boolean
  compare: (team: Team) => void
  open: (team: Team) => void
}) {
  return (
    <ol
      aria-label="Team results"
      className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-(--kit-gap)"
    >
      {teams.map((team, i) => (
        <li key={team.id} className="min-w-0">
          <TeamCard
            team={team}
            position={i + 1}
            side={side}
            reference={reference}
            canCompare={canCompare}
            compare={() => compare(team)}
            open={() => open(team)}
          />
        </li>
      ))}
    </ol>
  )
}
