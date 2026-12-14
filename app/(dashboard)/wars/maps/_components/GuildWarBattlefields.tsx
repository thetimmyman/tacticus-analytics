'use client'

import { useId } from 'react'
import {
  getGuildWarSeason,
  guildWarSeasonIds,
  guildWarSourceBuildId,
  seasonLabel
} from '../_data/guild-war-map'
import { BoardPool } from './BoardPool'
import { ZoneLayout } from './ZoneLayout'

export default function GuildWarBattlefields({
  seasonId = guildWarSeasonIds[0] ?? ''
}: {
  seasonId?: string
}) {
  const season = getGuildWarSeason(seasonId)
  const poolId = useId()
  const layoutId = useId()
  if (!season)
    return (
      <p role="status" className="text-sm text-secondary-wh40k">
        No battlefield layout is available for this season.
      </p>
    )
  const ids = { poolId, layoutId }
  return (
    <>
      <div className="grid items-start gap-(--kit-gap) md:grid-cols-[minmax(0,1fr)_minmax(0,1.22fr)]">
        <ZoneLayout season={season} {...ids} />
        <BoardPool boards={season.mapPool} {...ids} />
      </div>
      <p className="text-xs text-secondary-wh40k">
        {season.nextSeasonConfigId && (
          <>Next in rotation · {seasonLabel(season.nextSeasonConfigId)}. </>
        )}
        Game art and layout · {guildWarSourceBuildId}
      </p>
    </>
  )
}
