import playbooks from '@/data/boss-playbooks/playbooks.json'
import type { PlaybooksData } from '@/app/(dashboard)/boss-playbooks/types'
import type {
  SeasonalBossCardData,
  SeasonalBossHubData,
  SeasonalEncounterData
} from '@/app/(dashboard)/boss-playbooks/seasonal-hub-utils'
import { canonicalizeBossId } from '@/app/(dashboard)/boss-playbooks/utils/playbook-helpers'

export const library = playbooks as PlaybooksData
const stages = [
  ['magnus', 'Magnus', 'Abraxas', 'Thaumachus'],
  ['mortarion', 'Mortarion', 'Typhus', 'Rotbone'],
  ['ghazghkull', 'Ghazghkull', 'Gulgortz', 'Snotflogga'],
  ['avatar-of-khaine', 'Avatar', 'Maugan Ra', 'Eldryon'],
  ['silent-king', 'SilentKing', 'Anuphet', 'Aleph-Null'],
  ['riptide', 'Riptide', 'Shadowsun', 'Re’vas'],
  ['belisarius', 'Belisarius', 'Tan Gi’da', 'Actus']
] as const
const lineup = stages.map(([id]) =>
  canonicalizeBossId(id === 'belisarius' ? 'BelisariusRW' : id)
)
export const rotations = [
  { id: 'example-one', index: 1, canonicals: lineup.slice(4) },
  { id: 'example-two', index: 2, canonicals: lineup.slice(0, 6) },
  { id: 'example-three', index: 3, canonicals: lineup.slice(2) }
]
const units = ['Bellator', 'Calgar', 'Ragnar', 'Eldryon', 'Aethana']
const maps = ['C1_15', 'C1_18', 'C1_23', 'C1_37', 'C1_45', 'C1_70']

// Guild, replay and projection data is fictional. Local board art exercises
// image layout without making a request to the live map service.
export function exampleHub(
  mode = 'officer',
  season = 112
): SeasonalBossHubData {
  const officer = mode !== 'member' && mode !== 'targets-only'
  const failed = mode === 'unavailable'
  const blank = mode === 'blank'
  const cards = stages.map(
    ([id, bossType, first, second], index): SeasonalBossCardData => {
      const boss = library.bosses.find((entry) => entry.id === id)!
      const rarity = index < 2 ? 'Mythic' : 'Legendary'
      const setNumber = index < 2 ? index : index - 2
      const difficultyCode = rarity.charAt(0) + (setNumber + 1)
      const key = season + '-' + difficultyCode
      const encounter = (name: string, slot: number): SeasonalEncounterData => {
        const missing = blank || index === 4 || (index === 1 && slot === 2)
        const skipped = slot === 2 && index % 2 === 0
        const damage = 1820000 - index * 75000 - slot * 300000
        const board =
          maps[(index + slot + season - 112 + maps.length) % maps.length]!
        const role = String(8 - slot).repeat(18)
        const assigned = officer && !failed && index % 2 === 0 && !missing
        const replay = (at: number) => ({
          id: 'example-battle-' + key + '-' + slot + '-' + at,
          title:
            at === 0
              ? 'First pass with a melee team'
              : 'Example team with a long title for a second attempt',
          damage: damage - at * 250000,
          units,
          season: String(season),
          isFeatured: at === 1,
          isPinnedByGuild: at === 0,
          href: '/replays?boss=' + bossType + '&example=' + at,
          playbookId: id,
          mediaHref: null,
          visibility: 'guild'
        })
        return {
          key: key + '-' + slot,
          bossId: bossType + '-' + slot,
          bossType,
          encounterIndex: slot,
          encounterType: slot ? 'prime' : 'main',
          bossName: name,
          portraitLookupName: name,
          boardId: 'EXAMPLE_MAP_' + board,
          boardLabel: 'Map ' + (index + slot + 1),
          mapImageUrl:
            mode === 'broken-art'
              ? '/images/example-missing-map.webp'
              : missing
                ? null
                : '/images/game-assets/guild-war/boards/' + board + '.webp',
          topTeamUnits: missing ? [] : units,
          topDamage: missing ? null : damage,
          metaAtlasTopTeam: missing
            ? null
            : {
                teamHash: 'example',
                teamComposition: null,
                metaTeam: 'Melee',
                raritySet: difficultyCode,
                units,
                damageP90: damage - 120000,
                damageP75: damage - 160000,
                damageAvg: damage - 235000,
                attackCount: 138,
                season: String(season)
              },
          replayCount: missing ? 0 : 4,
          topReplays: missing ? [] : [replay(0), replay(1)],
          availableReplayCount: missing ? 0 : 4,
          metaAtlasBenchmarkRank: missing ? null : 2,
          replaysAboveMetaAtlasBenchmark: missing ? 0 : 1,
          battleMetrics: missing
            ? null
            : {
                averageDamage: damage - 170000,
                totalDamage: (damage - 170000) * 22,
                sampleCount: 22,
                totalTokens: 22,
                tokensByLoop: [
                  { loopIndex: 0, tokens: 8 },
                  { loopIndex: 1, tokens: 14 }
                ]
              },
          targetToken: missing
            ? null
            : { targetTokens: slot ? 4 : 14, skip: skipped, source: 'example' },
          roleIds: assigned ? [role] : [],
          roleLabels: assigned
            ? { [role]: slot ? 'Support group' : 'Raid team' }
            : {},
          notes:
            officer && !failed && !missing
              ? 'Review the marked team before using the last token.'
              : null,
          replayLinkMode: 'inherit',
          replayAutoCount: 2,
          extraLinks: [],
          customMessageUrl: null,
          wikiUrl: null,
          tacticusTableUrl: null,
          behaviour: skipped ? 'skip' : slot === 1 ? 'threshold' : 'kill',
          thresholdHpPct: slot === 1 ? 60 : null
        }
      }
      const main = encounter(boss.name, 0)
      return {
        ...main,
        key,
        playbookId: id,
        playbookName: boss.name,
        playbookHref: '/boss-playbooks/' + id,
        seasonNumber: season,
        rarity,
        setNumber,
        difficultyCode,
        mainEncounter: main,
        sideEncounters:
          index === 4 ? [] : [encounter(first, 1), encounter(second, 2)],
        seasonOps: null
      }
    }
  )
  return {
    seasonNumber: season,
    configId: 'example-two',
    capturedAt: '2026-07-07T00:00:00.000Z',
    currentSeasonNumber: 112,
    canManageHerald: officer,
    canManageTargets: officer || mode === 'targets-only',
    guildCode: 'EXAMPLE',
    guildReplayLinkMode: 'all',
    opsLoadFailed: failed,
    seasonOptions: [111, 112, 113, 114, 115, 116].map((n, i) => ({
      value: String(n),
      label: i < 3 ? ['Prior', 'Current', 'Next'][i] + ' · S' + n : 'S' + n,
      offset: n - 112,
      seasonNumber: n,
      isCurrent: n === 112,
      available: n !== 116
    })),
    groups:
      mode === 'empty' || season === 115
        ? []
        : [
            { rarity: 'Mythic', cards: cards.slice(0, 2) },
            { rarity: 'Legendary', cards: cards.slice(2) }
          ]
  }
}
export function playbookApi(mode: string) {
  let retry = mode === 'retry'
  let retryTarget = mode === 'retry-save'
  let retryHerald = mode === 'retry-save'
  return async (url: URL, method: string) => {
    if (url.pathname === '/api/playbooks/seasonal-hub' && method === 'GET') {
      if (retry) {
        retry = false
        return Response.json({ error: 'Temporarily offline' }, { status: 503 })
      }
      return Response.json({
        hub: exampleHub(mode, Number(url.searchParams.get('season')))
      })
    }
    if (mode !== 'member' && mode !== 'unavailable') {
      if (
        url.pathname === '/api/boss-assignments/target-tokens' &&
        method === 'PUT'
      ) {
        if (retryTarget) {
          retryTarget = false
          return Response.json({ error: 'Offline' }, { status: 503 })
        }
        return Response.json({ success: true })
      }
      if (mode !== 'targets-only') {
        if (url.pathname === '/api/herald/boss-config') {
          if (method === 'GET') return Response.json({ config: null })
          if (method === 'POST') {
            if (retryHerald) {
              retryHerald = false
              return Response.json({ error: 'Offline' }, { status: 503 })
            }
            return Response.json({ success: true })
          }
        }
        if (
          method === 'POST' &&
          [
            '/api/season-config/skip-prime',
            '/api/season-config/kill-threshold',
            '/api/season-config/notes-mode'
          ].includes(url.pathname)
        )
          return Response.json({ success: true })
      }
    }
    return Response.json({ error: 'No example available' }, { status: 405 })
  }
}
