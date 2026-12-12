'use client'

import { useQuery } from '@tanstack/react-query'
import { Button } from '@tacticus/ui-kit'
import { assertClientSession, dbClient } from '@/app/lib/db/client'
import { RecapDialog, RecapPreview } from './SeasonRecap'
import { seasonBoard } from './raid-boards'

interface Props {
  guild: string
  guildLabel: string
  season: string
  levels?: readonly string[]
}

function RaidSelection({ guild, guildLabel, season, levels = [] }: Props) {
  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ['raid-season-recap', guild, season, levels],
    queryFn: async ({ signal }) => {
      await assertClientSession()
      const { fetchRaid } = await import('./load-raid')
      return fetchRaid(dbClient(), guild, season, levels, signal)
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: 1
  })
  if (isPending || isFetching)
    return (
      <p role="status">
        Preparing {guildLabel} · Season {season}…
      </p>
    )
  if (error || !data)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        Could not load the full season.
        <Button type="button" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    )
  if (!data.tokens)
    return (
      <p role="status">
        No battles recorded for {guildLabel} in Season {season}. Try another
        season.
      </p>
    )
  return (
    <RecapPreview
      guildCode={guild}
      board={seasonBoard(guildLabel, season, data)}
      raid={{ season, data }}
    />
  )
}

export function RaidSeasonRecap(props: Props) {
  return (
    <RecapDialog disabled={!props.guild || !props.season}>
      <RaidSelection {...props} />
    </RecapDialog>
  )
}
