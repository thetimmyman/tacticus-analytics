import { amount, percent } from '@/app/components/season-recap/board'
import type { VOTLWData } from '@/app/components/votlw/load-awards'
import { gold } from '@/app/components/season-recap/canvas'
import { pointCount, visibleStages } from '@/app/components/votlw/season-report'
import type {
  DiscordEmbed,
  DiscordEmbedField,
  DiscordWebhookFile,
  DiscordWebhookPayload
} from '@/app/lib/discord/types'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'

export interface Poster {
  title: string
  /** One line above the picture. */
  note?: string
  file: DiscordWebhookFile
}
interface Totals {
  tokens: number
  damage: number
  loops: number
}
export interface RecapMessage {
  payload: DiscordWebhookPayload
  files: DiscordWebhookFile[]
}
type Label = (name: string) => string

const NAME_LIMIT = 48
const GOLD = parseInt(gold.slice(1), 16)

/** Names come from the game. Show them as typed, never as Discord markup. */
export function safeName(value: string) {
  const name = value
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const letters = Array.from(name)
  const short =
    letters.length > NAME_LIMIT
      ? letters.slice(0, NAME_LIMIT - 1).join('') + '…'
      : name
  return (
    short.replace(/@/g, '＠').replace(/[\\`*_~|<>[\]()#:]/g, '\\$&') ||
    'Unknown'
  )
}

// The opening line already gives the damage.
function totalsLine({ tokens, damage, loops }: Totals) {
  return [
    amount(tokens) + (tokens === 1 ? ' token' : ' tokens'),
    amount(damage / tokens) + ' per token',
    amount(loops) + (loops === 1 ? ' loop cleared' : ' loops cleared')
  ]
    .map(whole)
    .join(' · ')
}

/** Keeps a short phrase on one line. */
const whole = (phrase: string) => phrase.replace(/ /g, '\u00a0')

/** What was won, who won it, and why. A list indents a line that wraps. */
function won(prize: string, player: string, deed: string) {
  // A short reason moves to the next line whole instead of splitting.
  const why = deed.length <= 30 ? whole(deed) : deed
  return `- ${prize} · **${player}**` + (why && ', ' + why)
}

function honors(awards: VOTLWData, label: Label) {
  const season = awards.seasonAwards
  if (!season) return []
  const { topKiller, bestBomber, worstBomb, almostHadHim: near } = season
  const { mostImproved: star, tokenEfficiency: spirit } = season
  const nearBoss = awards.setWinners.find(
    (row) => row.levelString === near?.boss
  )
  const change = percent(Math.abs(star.improvementPct)).replace('+', '')
  const rows: [string, string | undefined, string][] = [
    [
      'Death Dealer',
      topKiller?.player,
      topKiller
        ? amount(topKiller.value) +
          (topKiller.value === 1 ? ' finishing hit' : ' finishing hits')
        : ''
    ],
    ['Machine Spirit', spirit.player, amount(spirit.ratio) + ' per token'],
    [
      'Rising Star',
      awards.improvementUnavailable ? undefined : star.player,
      'average hit ' +
        (star.improvementPct < 0 ? 'down ' : 'up ') +
        change +
        ' on last season'
    ],
    [
      'Demolition Expert',
      bestBomber?.player,
      bestBomber ? 'best bomb ' + amount(bestBomber.value) + ' damage' : ''
    ],
    [
      'So Close',
      near?.player,
      near
        ? 'left ' +
          (nearBoss ? getBossDisplayName(nearBoss.bossName) : near.boss) +
          ' on ' +
          amount(near.hpLeft) +
          ' HP'
        : ''
    ],
    [
      'Melta Malfunction',
      worstBomb?.player,
      worstBomb ? 'smallest bomb ' + amount(worstBomb.value) + ' damage' : ''
    ]
  ]
  return rows.flatMap(([prize, player, deed]) =>
    player ? [won(prize, safeName(label(player)), deed)] : []
  )
}

/** The best average on each boss, hardest boss first. */
function golds(awards: VOTLWData, label: Label) {
  return visibleStages(awards.setWinners, '').flatMap((row) => {
    const boss = row.levelString + ' ' + getBossDisplayName(row.bossName)
    // Two decimals throughout, so a list of averages lines up.
    const average = row.goldValue
      ? amount(row.goldValue).replace(/^(\d+\.\d)(?=\D)/, '$&0')
      : ''
    return row.gold
      ? [won(boss.trim(), safeName(label(row.gold)), average)]
      : []
  })
}

function podium(awards: VOTLWData, label: Label) {
  return awards.playerPoints
    .slice(0, 3)
    .map(
      (player, i) =>
        i +
        1 +
        '. **' +
        safeName(label(player.displayName)) +
        '** · ' +
        pointCount(player.totalPoints)
    )
}

function result(awards: VOTLWData, label: Label) {
  const [winner, next] = awards.playerPoints
  if (!winner) return ''
  const margin = next ? winner.totalPoints - next.totalPoints : 0
  return (
    '\n**' +
    safeName(label(winner.displayName)) +
    '**' +
    (awards.missingUsage ? ' leads' : ' wins') +
    ' Veteran of the Long War, the top award' +
    (!next
      ? '.'
      : margin > 0
        ? ', by ' + pointCount(margin) + '.'
        : ', on a tiebreak.')
  )
}

/** Why a result is provisional. */
const UNCHECKED =
  'we couldn’t check everyone’s unused tokens, which affect who qualifies for boss awards'

/** Whole lines only. Discord allows 6,000 characters across a message. */
function fit(lines: readonly string[], limit: number) {
  const kept: string[] = []
  let length = 0
  for (const line of lines) {
    length += line.length + 1
    if (length > limit) break
    kept.push(line)
  }
  return kept.join('\n')
}

function picture(poster: Poster) {
  return { image: { url: 'attachment://' + poster.file.name } }
}

export interface GuildRecap {
  guild: string
  season: number
  color: number
  awardsLink: string
  raidLink: string
  totals: Totals | null
  awards: VOTLWData
  label: Label
  trophy?: Poster
  snapshots: Poster[]
}

export function guildMessage(recap: GuildRecap): RecapMessage {
  const { awards, awardsLink, color, label, season, totals, trophy } = recap
  const [first, ...rest] = recap.snapshots
  const embeds: DiscordEmbed[] = []
  if (trophy) embeds.push({ color: GOLD, ...picture(trophy) })
  if (!awards.playerPoints.length)
    embeds.push({
      title: 'Season ' + season + ' awards',
      color,
      description:
        'No one scored award points this season.\n[See how points work](' +
        awardsLink +
        ')'
    })
  else {
    const lists: [string, string[]][] = [
      // The trophy already names the podium.
      ['Veteran of the Long War', trophy ? [] : podium(awards, label)],
      ['Best average damage by boss', golds(awards, label)],
      ['Season honors', honors(awards, label)]
    ]
    const fields = lists.flatMap(([name, lines]) =>
      lines.length ? [{ name, value: fit(lines, 900) }] : []
    )
    const link = '[See every award and how points work](' + awardsLink + ')'
    const last = fields.at(-1)
    if (last) last.value += '\n' + link
    embeds.push({
      title: 'Season ' + season + ' awards',
      color: trophy ? color : GOLD,
      ...(last ? { fields } : { description: link })
    })
  }
  if (totals)
    embeds.push({
      title: 'Raid results',
      color,
      description:
        totalsLine(totals) +
        (first
          ? '\nOpen the picture to see every boss, or [view the full results]('
          : '\n[See boss results and member standings](') +
        recap.raidLink +
        ')',
      ...(first ? picture(first) : {})
    })
  for (const poster of rest)
    embeds.push({
      title: poster.title,
      color,
      ...(poster.note ? { description: poster.note } : {}),
      ...picture(poster)
    })
  return {
    payload: {
      content:
        '**' +
        safeName(recap.guild) +
        ' finished Season ' +
        season +
        '**' +
        (totals ? ' with ' + amount(totals.damage) + ' damage.' : '.') +
        result(awards, label) +
        (awards.missingUsage && awards.playerPoints.length
          ? `\n\nProvisional: ${UNCHECKED}, so winners and points may change.`
          : ''),
      embeds,
      allowed_mentions: { parse: [] }
    },
    files: [...(trophy ? [trophy] : []), ...recap.snapshots].map(
      ({ file }) => file
    )
  }
}

export interface ClusterGuild {
  name: string
  tokens: number
  damage: number
  members: number
  winner?: { name: string; points: number; provisional: boolean }
  top?: { name: string; damage: number }
}
export interface ClusterRecap {
  cluster: string
  season: number
  color: number
  link: string
  /** Most damage first. */
  guilds: ClusterGuild[]
  /** Guilds whose last sync came before the final results. */
  late: string[]
  label: Label
  trophy?: Poster
}

/** Says whose results may be missing, so a total never looks final when it is not. */
function incomplete(late: readonly string[]) {
  if (!late.length) return ''
  const named = late.slice(0, 3).map((name) => `**${safeName(name)}**`)
  const more = late.length - named.length
  if (more) named.push(more + (more === 1 ? ' other guild' : ' other guilds'))
  const names = new Intl.ListFormat('en-GB').format(named)
  return `\n\nIncomplete: we don’t have final results from ${names}, so some of ${late.length > 1 ? 'their' : 'its'} damage may be missing.`
}

/** "Iron Concord cluster", without saying cluster twice. */
export const clusterTitle = (name: string) =>
  /cluster$/i.test(name.trim()) ? name : name + ' cluster'

export function clusterMessage(recap: ClusterRecap): RecapMessage {
  const { color, guilds, label, season, trophy } = recap
  const sum = (value: (guild: ClusterGuild) => number) =>
    guilds.reduce((total, guild) => total + value(guild), 0)
  const players = sum(({ members }) => members)
  const tokens = sum((guild) => guild.tokens)
  const winners = guilds.some(({ winner }) => winner)
  // The indent keeps each winner inside their guild's list item.
  const rows = guilds.map(
    ({ name, damage, winner }, i) =>
      `${i + 1}. **${safeName(name)}**, ${amount(damage)}` +
      (winner
        ? `\n   Veteran: ${safeName(label(winner.name))}` +
          (winner.provisional ? ' (provisional)' : '')
        : '')
  )
  const list = fit(rows, 3200)
  const listed = list.match(/^\d+\. /gm)?.length ?? 0
  const intro = winners
    ? 'Each guild’s Veteran of the Long War, the top award, is listed under it.\n'
    : ''
  const open = guilds
    .slice(0, listed)
    .filter(({ winner }) => winner?.provisional)
  const notes = [
    ...(listed < guilds.length
      ? [`Showing the top ${listed} of ${guilds.length} guilds.`]
      : []),
    ...(open[0]
      ? [
          (open.length > 1
            ? 'Some Veterans are'
            : `The Veteran in ${safeName(open[0].name)} is`) +
            ` provisional and may change: ${UNCHECKED}.`
        ]
      : [])
  ].join('\n')
  const top = guilds
    .flatMap(({ name, top }) => (top ? [{ ...top, guild: name }] : []))
    .sort((a, b) => b.damage - a.damage)[0]
  const sharpest = guilds
    .map((guild) => ({ ...guild, average: guild.damage / guild.tokens }))
    .sort((a, b) => b.average - a.average)[0]
  const best: DiscordEmbedField[] = []
  if (top)
    best.push({
      name: 'Most damage by a player',
      value: `**${safeName(label(top.name))}** of ${safeName(top.guild)}\n${amount(top.damage)} damage`,
      inline: true
    })
  if (sharpest && guilds.length > 1)
    best.push({
      name: 'Best damage per token',
      value: `**${safeName(sharpest.name)}**\n${amount(sharpest.average)} per token`,
      inline: true
    })
  const embeds: DiscordEmbed[] = [
    ...(trophy ? [{ color: GOLD, ...picture(trophy) }] : []),
    {
      title: 'Guild standings',
      url: recap.link,
      color: trophy ? color : GOLD,
      description: intro + list + (notes && '\n\n' + notes),
      fields: best
    }
  ]
  return {
    payload: {
      content:
        `**${/^the /i.test(recap.cluster) ? '' : 'The '}${clusterTitle(safeName(recap.cluster))} finished Season ${season}** with ${amount(sum(({ damage }) => damage))} damage` +
        `. ${amount(players)} ${players === 1 ? 'player' : 'players'} used ${amount(tokens)} ${tokens === 1 ? 'token' : 'tokens'}.` +
        incomplete(recap.late),
      embeds,
      allowed_mentions: { parse: [] }
    },
    files: trophy ? [trophy.file] : []
  }
}
