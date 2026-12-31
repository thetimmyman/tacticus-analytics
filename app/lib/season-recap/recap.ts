import 'server-only'
import { initNodeSolver } from '../boss-assignments/init-node-solver'
import { awardTotals } from './award-totals'

import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  palette,
  type GuildStyle
} from '@/app/components/season-recap/identity'
import { fetchRaid } from '@/app/components/season-recap/load-raid'
import { loadStyle } from '@/app/components/season-recap/load-style'
import {
  pagesFor,
  raidPages,
  withNames,
  type RecapPage
} from '@/app/components/season-recap/pages'
import { seasonBoard } from '@/app/components/season-recap/raid-boards'
import type { AwardsPage } from '@/app/components/season-recap/awards'
import type { RaidReport } from '@/app/components/season-recap/raid'
import { amount } from '@/app/components/season-recap/board'
import { renderPoster } from '@/app/components/season-recap/render'
import {
  loadVOTLWData,
  type VOTLWData
} from '@/app/components/votlw/load-awards'
import { pointCount, visibleStages } from '@/app/components/votlw/season-report'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { createComponentLogger } from '@/app/lib/logging'
import { getSeasonProgressionConfig } from '@/app/lib/loki/season-configs'
import { resolveMemberLabel } from '@/app/lib/member-labels'
import { getMemberLabelMap } from '@/app/lib/member-labels-server'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import {
  clusterMessage,
  clusterTitle,
  guildMessage,
  type ClusterGuild,
  type Poster,
  type RecapMessage
} from './message'

const logger = createComponentLogger('season-recap')
/** Raid data synced this long after the end is final. The claim uses it too. */
const FINAL_AFTER_MS = 10 * 60_000
const BRAND = 'tacticusanalytics.com'

function site(path: string, query: Record<string, string>) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://' + BRAND
  return origin.replace(/\/+$/, '') + path + '?' + new URLSearchParams(query)
}

function levelsFor(season: number) {
  try {
    return getSeasonProgressionConfig(season)?.loopSequence ?? []
  } catch {
    // The recap can infer repeated sets from the battle log.
    return []
  }
}

const embedColor = (style: GuildStyle) =>
  parseInt(palette(style).light.slice(1), 16)

interface Drawing {
  page: RecapPage | AwardsPage
  name: string
  title: string
  note?: string
  alt: string
}

async function drawAll(pages: Drawing[], style: GuildStyle): Promise<Poster[]> {
  // The canvas library is native code, so only load it when there is work.
  const { serverSurface } = await import('./server-surface')
  const surface = await serverSurface()
  const posters: Poster[] = []
  for (const { page, name, title, note, alt } of pages) {
    const data = await renderPoster(page, BRAND, style, surface)
    posters.push({ title, note, file: { name, data, description: alt } })
  }
  return posters
}

/** The results still go out when an image cannot be drawn. */
async function draw(...args: Parameters<typeof drawAll>): Promise<Poster[]> {
  try {
    return await drawAll(...args)
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      'Season recap images could not be drawn'
    )
    return []
  }
}

const podiumText = ({ podium }: AwardsPage) =>
  podium.map(({ name, points }) => `${name}, ${points}`).join('; ')

/** One picture per page. Only the first explains what they show. */
function series(
  pages: RecapPage[],
  file: string,
  heading: string,
  note: string,
  where: string
): Drawing[] {
  return pages.map((page, i) => {
    const part = pages.length > 1 ? ` (${i + 1} of ${pages.length})` : ''
    const title = heading + part
    return {
      page,
      name: `${file}-${i + 1}.png`,
      title,
      note: i ? undefined : note,
      alt: `${title} for ${where}`
    }
  })
}

function guildPages(
  board: ReturnType<typeof seasonBoard>,
  season: number,
  raid: RaidReport,
  awards: VOTLWData,
  label: (name: string) => string
) {
  const where = `${board.guild}, season ${season}`
  const podium = awards.playerPoints.slice(0, 3).map((player) => ({
    name: label(player.displayName),
    points: pointCount(player.totalPoints)
  }))
  const winner = awards.playerPoints[0]?.displayName
  // Stages come hardest first.
  const stages = visibleStages(awards.setWinners, '')
  const won = stages.filter(({ gold }) => gold === winner)
  const [best] = won
  const trophy: AwardsPage = {
    kind: 'awards',
    guild: board.guild,
    season,
    // The card can be shared without the message, so it says this too.
    title:
      'Veteran of the Long War' + (awards.missingUsage ? ', provisional' : ''),
    podium,
    boss: best?.bossName,
    caption:
      best &&
      'Best on ' +
        (won.length > 1
          ? `${won.length} of ${stages.length} bosses`
          : getBossDisplayName(best.bossName))
  }
  const [overview] = raidPages(board, raid, 'bosses')
  return [
    ...(podium.length
      ? [
          {
            page: trophy,
            name: 'awards.png',
            title: 'Season awards',
            alt: `Season awards for ${where}: ${podiumText(trophy)}`
          }
        ]
      : []),
    ...(overview
      ? [
          {
            page: overview,
            name: 'bosses.png',
            title: 'Boss results',
            alt: `Boss results for ${where}`
          }
        ]
      : []),
    ...series(
      raidPages(board, raid, 'loops'),
      'loops',
      'Tokens by loop',
      'How many tokens the guild spent on each boss, loop by loop.',
      where
    ),
    ...series(
      pagesFor(board),
      'standings',
      'Member standings',
      'How each member’s hits compare with the guild average. Open the picture to find your row.',
      where
    )
  ]
}

/** Null when the guild fought nothing this season. */
export async function guildRecap(
  db: TypedSupabaseClient,
  code: string,
  season: number,
  images = true
): Promise<RecapMessage | null> {
  const id = String(season)
  const [awards, raid, style, labels] = await Promise.all([
    loadVOTLWData(db, code, id, awardTotals),
    fetchRaid(db, code, id, levelsFor(season), undefined, initNodeSolver),
    loadStyle(db, code),
    getMemberLabelMap()
  ])
  if (!raid.tokens && !awards.playerPoints.length) return null
  const label = (name: string) => resolveMemberLabel(name, labels)
  const board = withNames(
    seasonBoard(awards.guildLabel, id, raid),
    false,
    label
  )
  const [trophy, ...snapshots] = images
    ? await draw(guildPages(board, season, raid, awards, label), style)
    : []
  const awarded = awards.playerPoints.length > 0
  return guildMessage({
    guild: awards.guildLabel,
    season,
    color: embedColor(style),
    awardsLink: site('/votlw', { guild: code, season: id }),
    raidLink: site('/dashboard', { guild: code, season: id }),
    totals: raid.tokens
      ? {
          tokens: raid.tokens,
          damage: raid.damage,
          loops: raid.loops.filter((loop) => loop.complete).length
        }
      : null,
    awards,
    label,
    trophy: awarded ? trophy : undefined,
    snapshots: awarded || !trophy ? snapshots : [trophy, ...snapshots]
  })
}

async function clusterGuild(
  db: TypedSupabaseClient,
  guild: { guild_code: string; display_name: string | null },
  season: number
): Promise<ClusterGuild> {
  const id = String(season)
  const [awards, raid] = await Promise.all([
    loadVOTLWData(db, guild.guild_code, id, awardTotals),
    fetchRaid(
      db,
      guild.guild_code,
      id,
      levelsFor(season),
      undefined,
      initNodeSolver
    )
  ])
  const winner = awards.playerPoints[0]
  const top = raid.players.reduce<(typeof raid.players)[number] | undefined>(
    (best, player) => (!best || player.damage > best.damage ? player : best),
    undefined
  )
  return {
    name: formatGuildDisplayLabel(guild),
    tokens: raid.tokens,
    damage: raid.damage,
    members: raid.players.length,
    winner: winner && {
      name: winner.displayName,
      points: winner.totalPoints,
      provisional: awards.missingUsage
    },
    top: top && { name: top.name, damage: top.damage }
  }
}

/** Null when no guild in the cluster fought this season. */
export async function clusterRecap(
  db: TypedSupabaseClient,
  clusterId: string,
  season: number,
  images = true
): Promise<RecapMessage | null> {
  const cluster = await db
    .from('clusters')
    .select('cluster_code,display_name')
    .eq('id', clusterId)
    .single()
  if (cluster.error) throw cluster.error
  const calendar = await db
    .from('season_calendar')
    .select('ends_at')
    .eq('season_id', season)
    .single()
  if (calendar.error) throw calendar.error
  const final = Date.parse(calendar.data.ends_at) + FINAL_AFTER_MS
  const members = await db
    .from('guild_config')
    .select('guild_code,display_name,last_successful_sync')
    .eq('cluster_code', cluster.data.cluster_code)
    .eq('enabled', true)
    .order('guild_code')
  if (members.error) throw members.error
  const late = members.data
    .filter((guild) => !(Date.parse(guild.last_successful_sync ?? '') >= final))
    .map((guild) => formatGuildDisplayLabel(guild))
  const guilds: (ClusterGuild & { code: string })[] = []
  // One at a time: a full season log per guild is heavy on the database.
  for (const guild of members.data) {
    const result = await clusterGuild(db, guild, season)
    if (result.tokens) guilds.push({ ...result, code: guild.guild_code })
  }
  guilds.sort((a, b) => b.damage - a.damage)
  const [first] = guilds
  if (!first) return null
  const labels = await getMemberLabelMap()
  const style = await loadStyle(db, cluster.data.cluster_code)
  const name = cluster.data.display_name || cluster.data.cluster_code
  const page: AwardsPage = {
    kind: 'awards',
    guild: clusterTitle(name),
    season,
    title: 'Top guild',
    emblem: images ? await loadStyle(db, first.code) : undefined,
    podium: guilds.slice(0, 3).map((guild) => ({
      name: guild.name,
      points: amount(guild.damage) + ' damage'
    }))
  }
  const [trophy] = images
    ? await draw(
        [
          {
            page,
            name: 'top-guilds.png',
            title: 'Top guilds',
            alt: `Top guilds of ${name}, season ${season}: ${podiumText(page)}`
          }
        ],
        style
      )
    : []
  return clusterMessage({
    cluster: name,
    season,
    color: embedColor(style),
    link: site('/leaderboards', { season: String(season) }),
    guilds,
    late,
    label: (player) => resolveMemberLabel(player, labels),
    trophy
  })
}
