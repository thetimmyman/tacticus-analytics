/**
 * Figures for the home readiness strip, derived only from data the briefing page
 * already holds. A figure is `ready`, `loading` (a live value is still on its way),
 * `not-recorded` (the source answered without a value) or `unavailable` (the source
 * did not answer). None of the non-ready states reads as zero.
 */

import { formatBossHp } from './format-boss-hp'

export type ReadinessFigureId =
  'raid-tokens' | 'bombs' | 'boss' | 'guild-rank' | 'your-rank'

export type ReadinessFigureState =
  'ready' | 'loading' | 'not-recorded' | 'unavailable'

export interface ReadinessFigure {
  id: ReadinessFigureId
  label: string
  state: ReadinessFigureState
  /** Present when `state` is `ready`. */
  value?: string
  /** Short qualifier under the value, e.g. the next refill or the boss name. */
  detail?: string
  href: string
}

interface TokenStatus {
  current: number
  max: number
  nextInSeconds: number | null
}

export interface ReadinessInput {
  /** Live raid status reported by the token panel, once it has loaded. */
  liveGuildRaid: TokenStatus | null
  liveBombs: TokenStatus | null
  /** Server snapshot; absent when the home summary or its token data is missing. */
  snapshotGuildRaid?: TokenStatus
  snapshotBombs?: TokenStatus
  /** The player's key lets the token panel fetch live values. */
  hasPlayerApiKey: boolean
  /** The live token read has run past its patience; stop showing "loading". */
  liveTokensTimedOut?: boolean
  /** `false` when the home summary did not load at all. */
  summaryLoaded: boolean
  boss?: { displayName: string; hpPercentage: number; loop: number | null }
  guildRank?: number | null
  playerRank?: number | null
}

function formatRefill(seconds: number | null): string | undefined {
  if (seconds === null || seconds <= 0) return undefined
  const minutes = Math.ceil(seconds / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `next in ${h}h ${m}m` : `next in ${m}m`
}

function tokenFigure(
  id: 'raid-tokens' | 'bombs',
  label: string,
  live: TokenStatus | null,
  snapshot: TokenStatus | undefined,
  input: ReadinessInput
): ReadinessFigure {
  const href = '/dashboard'
  const status = live ?? snapshot
  if (status) {
    return {
      id,
      label,
      state: 'ready',
      value: `${status.current} / ${status.max}`,
      detail: formatRefill(status.nextInSeconds),
      href
    }
  }
  // A key means the token panel is still fetching; without one nothing is coming.
  if (input.liveGuildRaid) {
    // The live read finished and carried no value for this token.
    return { id, label, state: 'not-recorded', href }
  }
  if (input.hasPlayerApiKey && !input.liveTokensTimedOut) {
    return { id, label, state: 'loading', href }
  }
  // With a key the read failed or timed out; without one nothing was ever recorded.
  return {
    id,
    label,
    state: input.hasPlayerApiKey ? 'unavailable' : 'not-recorded',
    href
  }
}

function rankFigure(
  id: 'guild-rank' | 'your-rank',
  label: string,
  rank: number | null | undefined,
  summaryLoaded: boolean,
  href: string
): ReadinessFigure {
  if (!summaryLoaded) return { id, label, state: 'unavailable', href }
  if (rank === null || rank === undefined || rank <= 0) {
    return { id, label, state: 'not-recorded', href }
  }
  return { id, label, state: 'ready', value: `#${rank}`, href }
}

export function buildReadinessFigures(
  input: ReadinessInput
): ReadinessFigure[] {
  const { boss, summaryLoaded } = input
  const bossFigure: ReadinessFigure = boss
    ? {
        id: 'boss',
        label: 'Boss HP left',
        state: 'ready',
        value: formatBossHp(boss.hpPercentage),
        detail:
          boss.loop !== null
            ? `${boss.displayName} · lap ${boss.loop}`
            : boss.displayName,
        href: '/boss'
      }
    : {
        id: 'boss',
        label: 'Boss HP left',
        state: summaryLoaded ? 'not-recorded' : 'unavailable',
        href: '/boss'
      }
  return [
    tokenFigure(
      'raid-tokens',
      'Raid tokens',
      input.liveGuildRaid,
      input.snapshotGuildRaid,
      input
    ),
    tokenFigure('bombs', 'Bombs', input.liveBombs, input.snapshotBombs, input),
    bossFigure,
    rankFigure(
      'guild-rank',
      'Guild rank',
      input.guildRank,
      summaryLoaded,
      '/leaderboards'
    ),
    rankFigure(
      'your-rank',
      'Your rank',
      input.playerRank,
      summaryLoaded,
      '/player-stats'
    )
  ]
}
