let reads = 0
let details = 0
export function resetPublicDirectory() {
  reads = 0
  details = 0
}
export function publicDirectory() {
  const story = new URLSearchParams(window.location.search).get('id') ?? ''
  if (!story.startsWith('ui-public-guilds--'))
    throw new Error('Unsupported directory example')
  const scene = story.split('--')[1]
  const clock = '2026-12-01T14:00:00Z'
  const names = [
    'Azure Guard',
    'Dawn Watch',
    'Cinder Legion',
    'Ash Vanguard',
    'Crimson Signal',
    'Verdant Fleet',
    'Northwind',
    'Umbral Covenant',
    'Pale Banner',
    'Lionheart'
  ]
  const cards = Array.from({ length: scene === 'empty' ? 0 : 43 }, (_, i) => {
    const custom = i === 0 && scene === 'long'
    const estimated = i === 1
    return {
      guild_code: 'example-' + i,
      guild_name: custom
        ? 'AnExceptionallyLongGuildNameWithoutSpacesToCheckAlignment'
        : (names[i] ?? 'Example guild ' + (i + 1)),
      guild_tag: custom ? 'LONGEXAMPLETAGVALUE' : 'G' + (i + 101),
      cluster_code: i % 3 === 0 ? 'EX' : i % 3 === 1 ? 'EN' : null,
      cluster_name: i % 3 === 0 ? 'Aurora' : i % 3 === 1 ? 'Ember' : '',
      season: scene === 'mixed' && i === 0 ? 111 : 112,
      rank: custom ? 1 : i === 42 ? 15320 : i + 1,
      war_rank: custom ? 16429 : i % 3 === 1 ? null : 4 + i * 11,
      total_damage: Math.round(1368200000 * (1 - i / 54)),
      total_battles: 2900 - i * 32,
      active_players: 30 - (i % 17),
      avg_damage_per_battle: 489610 - i * 5593,
      veteran_count: 25 - (i % 26),
      explore_privacy_mode: estimated
        ? ['hide_primes', 'hide_players', 'obfuscate_values']
        : ['public'],
      first_hit: '560000',
      last_updated: clock
    }
  })
  let code: unknown
  const query = {
    select: () => query,
    order: () => query,
    eq: (_key: string, value: unknown) => {
      code = value
      return query
    },
    abortSignal: () => query,
    range: async (from: number, to: number) => {
      const n = ++reads
      performance.mark('directory-example:cards')
      await new Promise((done) => setTimeout(done, 80))
      if (
        (scene === 'interrupted' && n === 1) ||
        (scene === 'reload' && n === 2)
      )
        return { data: null, error: { message: 'Example interruption' } }
      const data = scene === 'reload' && n > 2 ? cards.slice(2) : cards
      return { data: data.slice(from, to + 1), count: data.length, error: null }
    },
    maybeSingle: async () => {
      const request = ++details
      performance.mark('directory-example:hits')
      await new Promise((done) =>
        setTimeout(done, scene === 'changed' && request === 1 ? 250 : 45)
      )
      if (scene === 'tier-retry' && request === 1)
        return { data: null, error: { message: 'Interrupted' } }
      const card = cards.find((row) => row.guild_code === code)
      if (!card) return { data: null, error: null }
      const names = [
        scene === 'long' ? 'Example encounter' : 'Magnus',
        'Abraxas',
        'Thaumacus',
        'Mortarion',
        'Rotbone',
        'Corrodius',
        'Ghazghkull',
        'Tanksmasha',
        'Gibbascrapz'
      ]
      const hits = names.map((boss, i) => ({
        boss,
        rarity: i < 3 ? 'Mythic' : 'Legendary',
        tier: i < 3 ? 9 : 7,
        set: i < 6 ? 0 : 1,
        encounterId: i % 3,
        player:
          i === 0 && scene === 'long'
            ? 'AnExampleOfALongPlayerNameThatMayWrap'
            : 'Pilot ' + (i + 1),
        damage: Math.round(784920 - i * 46760),
        metaTeam: i % 2 ? 'Other' : 'Admech'
      }))
      const anon = card.explore_privacy_mode.includes('hide_players')
      const entries = [
        ...hits,
        { ...hits[0]!, tier: 7, player: 'Juniper', damage: 653022 },
        { ...hits[0]!, tier: 5, player: 'Violet', damage: 570129 }
      ]
      return {
        data: {
          ...card,
          last_updated:
            scene === 'changed' && request === 1
              ? '2026-12-01T15:00:00Z'
              : clock,
          top_boss_hits: anon
            ? entries
                .filter((hit) => hit.encounterId === 0)
                .map((hit) => ({ ...hit, player: 'Anonymous Warrior' }))
            : entries,
          votlw_champions: [
            {
              player: anon ? 'Anonymous Warrior' : 'Juniper',
              season: '111',
              points: 8000
            }
          ]
        },
        error: null
      }
    }
  }
  return query
}
