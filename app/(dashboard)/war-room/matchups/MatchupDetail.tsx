import { useId } from 'react'
import { ClearRing } from './ClearRing'
import Link from 'next/link'
import { ArrowUpRight, Star } from 'lucide-react'
import { Chip, Panel } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import {
  LOW_SAMPLE_BATTLES,
  type GridCell
} from '@/app/lib/war/meta-insights/matchup-grid'
import { formatCount } from '@/app/lib/war/meta-insights/meta-insights'
import { percent, REPORT_FLOOR } from '../snapshot-text'
import { pointDifference, type Pair } from './comparison'

export function GuildTeamsLink({ href }: { href: string }) {
  return (
    <Link
      className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold hover:underline"
      href={href}
    >
      Your teams
      <ArrowUpRight aria-hidden className="size-4" />
    </Link>
  )
}

function Outcomes({
  cell,
  average
}: {
  cell: GridCell
  average: number | null
}) {
  const clears = Math.round(cell.battles * cell.rate)
  const holds = cell.battles - clears
  return (
    <Panel>
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
        <div className="relative mx-auto size-28 shrink-0 text-primary-wh40k">
          <ClearRing rate={cell.rate} average={average} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <strong className="text-2xl tabular-nums">
              {percent(cell.rate)}
            </strong>
            <span className="text-xs text-secondary-wh40k">Clear rate</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 basis-36 space-y-1 text-sm tabular-nums">
          <h3 className="text-base font-semibold">
            {formatCount(cell.battles)} battles
          </h3>
          <p>
            {formatCount(clears)} {clears === 1 ? 'clear' : 'clears'} ·{' '}
            {formatCount(holds)} {holds === 1 ? 'hold' : 'holds'}
          </p>
          {average !== null && (
            <p className="text-xs text-secondary-wh40k">
              Grid average {percent(average)} ·{' '}
              {pointDifference(cell.rate, average)}
            </p>
          )}
        </div>
      </div>
    </Panel>
  )
}

export function MatchupDetail({
  pair,
  cell,
  average,
  leader,
  href,
  onClose
}: {
  pair: Pair
  cell?: GridCell
  average: number | null
  leader?: GridCell
  href: string
  onClose: () => void
}) {
  const title = useId()
  const best = !!cell && cell === leader
  return (
    <ModalShell
      size="sm"
      contentClassName="bg-(--dropdown-bg-solid)!"
      onClose={onClose}
      titleId={title}
    >
      <div>
        <p className="text-xs font-medium text-secondary-wh40k">
          Attack vs defense
        </p>
        <h2 id={title} className="text-lg font-bold wrap-anywhere">
          {pair.attack} vs {pair.defense}
        </h2>
      </div>
      {cell ? (
        <Outcomes cell={cell} average={average} />
      ) : (
        <Panel>
          <h3 className="font-semibold">No reported rate</h3>
          <p className="text-sm text-secondary-wh40k">
            This pair needs at least {REPORT_FLOOR} recorded battles to appear
            in the report.
          </p>
        </Panel>
      )}
      {cell?.lowSample && (
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="warn" icon={null}>
            Low sample
          </Chip>
          <p className="min-w-0 flex-1 basis-48 text-sm">
            Pairs below {LOW_SAMPLE_BATTLES} battles are excluded from the
            ranking.
          </p>
        </div>
      )}
      <div className="space-y-1">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold wrap-anywhere">
          <Star
            aria-hidden
            className="size-4 shrink-0"
            fill={best ? 'currentColor' : 'none'}
          />
          Top attack against {pair.defense}
        </h3>
        {leader ? (
          <>
            <p className="text-sm wrap-anywhere">
              {leader.attack} · {percent(leader.rate)} clear over{' '}
              {formatCount(leader.battles)} battles
            </p>
            <p className="text-xs text-secondary-wh40k">
              The star marks the highest lower bound of the 95% Wilson interval
              in the grid ({percent(leader.lower)}). It favors rates supported
              by more battles.
            </p>
          </>
        ) : (
          <p className="text-sm">
            No visible pair has the {LOW_SAMPLE_BATTLES} battles needed for a
            ranking.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-(--card-border) pt-2">
        <p className="min-w-0 flex-1 basis-40 text-xs text-secondary-wh40k">
          Compare your own lineups against {pair.defense} in the War Room.
        </p>
        <GuildTeamsLink href={href} />
      </div>
    </ModalShell>
  )
}
