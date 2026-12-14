'use client'

import { Button, EmptyState, Panel, Spinner } from '@tacticus/ui-kit'
import { RefreshCw } from 'lucide-react'
import SeasonStartBoardView from './SeasonStartBoardView'
import { useSeasonStartBoard } from './useSeasonStartBoard'

/** Loads the guild's board and wires the claim and release actions. */
export default function SeasonStartBoardPanel({
  guildCode
}: {
  guildCode: string
}) {
  const { board, isLoading, isFetching, error, refetch, claim, release } =
    useSeasonStartBoard(guildCode)

  if (isLoading) {
    return (
      <Panel>
        <div className="flex justify-center py-12">
          <Spinner label="Loading the season start board" />
        </div>
      </Panel>
    )
  }

  if (!board) {
    return (
      <Panel>
        <EmptyState
          title="The board could not be loaded"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          }
        >
          {error instanceof Error ? error.message : 'Unknown error'}
        </EmptyState>
      </Panel>
    )
  }

  const failed = claim.error ?? release.error
  return (
    <SeasonStartBoardView
      board={board}
      stale={!!error}
      refreshing={isFetching}
      busy={claim.isPending || release.isPending}
      error={failed instanceof Error ? failed.message : null}
      onClaim={(slot, playerId) => {
        release.reset()
        claim.mutate({ tier: slot.tier, set: slot.set, playerId })
      }}
      onRelease={(playerId) => {
        const target = board.claims.find(
          (entry) => entry.playerId === (playerId ?? board.me)
        )
        if (!target) return
        claim.reset()
        release.mutate({ tier: target.tier, set: target.set, playerId })
      }}
      onRefresh={() => {
        claim.reset()
        release.reset()
        void refetch()
      }}
    />
  )
}
