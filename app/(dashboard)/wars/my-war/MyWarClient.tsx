'use client'

import { useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  CircleHelp,
  Crosshair,
  RefreshCw,
  XCircle
} from 'lucide-react'
import {
  Button,
  ClientDate,
  DataTable,
  EmptyState,
  Skeleton,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { InlineAlert } from '@/app/components/ui'
import { useHeroCatalog } from '@/app/lib/catalogs/heroes'
import { resolveHeroPortrait } from '@/app/lib/catalogs/hero-portrait-resolver'
import { zoneDisplayName } from '@/app/lib/war/war-naming'
import type {
  MyAttack,
  MyAttackOutcome,
  MyAttackUnit
} from '@/app/lib/war/my-attacks'
import { formatNumber } from '@tacticus/app-core/formatters'
import { UnitRow } from '../_components/war-shared'
import { useMyAttacks } from './useMyAttacks'

const OUTCOME_VIEW: Record<
  MyAttackOutcome,
  { label: string; Icon: typeof CheckCircle2; tone: string }
> = {
  win: { label: 'Win', Icon: CheckCircle2, tone: 'text-(--success)' },
  loss: { label: 'Loss', Icon: XCircle, tone: 'text-(--danger)' },
  unknown: {
    label: 'Not recorded',
    Icon: CircleHelp,
    tone: 'text-secondary-wh40k'
  }
}

function OutcomeLabel({ outcome }: { outcome: MyAttackOutcome }) {
  const { label, Icon, tone } = OUTCOME_VIEW[outcome]
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${tone}`}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}

function Lineup({
  units,
  enrich,
  emptyLabel,
  allDefeated
}: {
  units: MyAttackUnit[]
  enrich: (units: MyAttackUnit[]) => MyAttackUnit[]
  emptyLabel: string
  allDefeated?: boolean
}) {
  if (units.length === 0) {
    return <span className="text-(--text-tertiary)">{emptyLabel}</span>
  }
  return (
    <div className="pb-2 text-primary-wh40k">
      <UnitRow units={enrich(units)} size="sm" allDefeated={allDefeated} />
    </div>
  )
}

function LoadingRows() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading your attacks"
      className="space-y-2"
    >
      {[0, 1, 2, 3].map((index) => (
        <Skeleton key={index} className="h-20 w-full rounded-lg" />
      ))}
      <span className="sr-only">Loading your attacks…</span>
    </div>
  )
}

export default function MyWarClient() {
  const {
    data,
    error,
    isPending,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useMyAttacks()
  const { data: catalog } = useHeroCatalog()

  const enrich = useCallback(
    (units: MyAttackUnit[]): MyAttackUnit[] => {
      if (!catalog) return units
      return units.map((unit) => {
        const resolved = resolveHeroPortrait(unit.id, catalog)
        if (!resolved.hero) return unit
        return {
          ...unit,
          name: resolved.displayName,
          portraitUrl: resolved.portraitUrl || undefined
        }
      })
    },
    [catalog]
  )

  // A refetch can repeat a row that moved across a page boundary.
  const attacks = useMemo(() => {
    const seen = new Set<string>()
    const rows: MyAttack[] = []
    for (const page of data?.pages ?? []) {
      for (const attack of page.attacks) {
        if (seen.has(attack.id)) continue
        seen.add(attack.id)
        rows.push(attack)
      }
    }
    return rows
  }, [data])

  const columns = useMemo<DataTableColumn<MyAttack>[]>(
    () => [
      {
        key: 'war',
        header: 'War',
        sortable: false,
        render: (attack) => (
          <div>
            <Link
              href={`/wars/${encodeURIComponent(attack.warId)}`}
              className="font-medium text-primary-wh40k underline decoration-(--text-tertiary) underline-offset-2 hover:decoration-current"
            >
              {attack.opponentGuildName
                ? `vs ${attack.opponentGuildName}`
                : 'Opponent not recorded'}
            </Link>
            <div className="text-xs font-normal text-(--text-tertiary)">
              {attack.time ? (
                <ClientDate date={attack.time} format="smart" />
              ) : (
                'Time not recorded'
              )}
            </div>
          </div>
        )
      },
      {
        key: 'zone',
        header: 'Zone',
        sortable: false,
        render: (attack) =>
          attack.zoneType ? zoneDisplayName(attack.zoneType) : 'Not recorded'
      },
      {
        key: 'yourTeam',
        header: 'Your team',
        sortable: false,
        render: (attack) => (
          <Lineup
            units={attack.attackerUnits}
            enrich={enrich}
            emptyLabel="Not recorded"
          />
        )
      },
      {
        key: 'defence',
        header: 'Defence',
        sortable: false,
        render: (attack) => (
          <div>
            <Lineup
              units={attack.defenderUnits}
              enrich={enrich}
              emptyLabel="Not recorded"
              allDefeated={attack.outcome === 'win'}
            />
            {attack.defenderName && (
              <div className="mt-0.5 text-xs text-(--text-tertiary)">
                {attack.defenderName}
              </div>
            )}
          </div>
        )
      },
      {
        key: 'outcome',
        header: 'Outcome',
        sortable: false,
        render: (attack) => <OutcomeLabel outcome={attack.outcome} />
      },
      {
        key: 'score',
        header: 'Score',
        sortable: false,
        align: 'right',
        render: (attack) =>
          attack.score === null ? 'Not recorded' : formatNumber(attack.score)
      }
    ],
    [enrich]
  )

  const heading = (
    <header className="space-y-1">
      <h1 className="text-2xl font-bold text-primary-wh40k sm:text-3xl">
        My War
      </h1>
      <p className="text-sm text-secondary-wh40k">
        Your own recent guild war attacks, newest first. A win means the
        defenders were cleared; some older attacks have no lineup recorded.
      </p>
    </header>
  )

  if (isPending) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {heading}
        <LoadingRows />
      </div>
    )
  }

  if (error && attacks.length === 0) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {heading}
        <InlineAlert
          tone="danger"
          role="alert"
          title="Your attacks could not be loaded"
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                className={`mr-2 h-3 w-3 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Try again
            </Button>
          }
        >
          This is a loading problem, not an empty history. Try again in a
          moment.
        </InlineAlert>
      </div>
    )
  }

  const linked = data?.pages[0]?.linked ?? false
  if (!linked) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {heading}
        <EmptyState
          icon={Crosshair}
          title="Link your player profile to see your attacks"
          action={
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center text-sm font-medium text-(--primary) underline-offset-2 hover:underline"
            >
              Open profile
            </Link>
          }
        >
          Your attacks are matched to your linked player and guild.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6">
      {heading}
      {error && (
        <InlineAlert
          tone="warning"
          role="alert"
          title="Could not load more attacks"
        >
          The attacks below are still valid. Use Load more to try again.
        </InlineAlert>
      )}
      <DataTable
        rows={attacks}
        columns={columns}
        rowKey={(attack) => attack.id}
        mobileCard="auto"
        empty={
          <EmptyState icon={Crosshair} title="No recorded attacks yet">
            Attacks from guild wars your guild has imported will appear here.
          </EmptyState>
        }
      />
      {attacks.length > 0 && (
        <div className="flex flex-col items-center gap-2 pb-2">
          <p className="text-xs text-(--text-tertiary)" aria-live="polite">
            Showing {attacks.length}{' '}
            {attacks.length === 1 ? 'attack' : 'attacks'}
            {hasNextPage ? ', older ones are available' : ''}
          </p>
          {hasNextPage && (
            <Button
              variant="outline"
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="min-h-11"
            >
              {isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
