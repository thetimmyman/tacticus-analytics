import { describe, expect, it } from 'vitest'
import type { VOTLWData } from '@/app/components/votlw/load-awards'
import {
  clusterMessage,
  guildMessage,
  safeName,
  type ClusterGuild,
  type GuildRecap,
  type Poster
} from '@/app/lib/season-recap/message'

const player = (displayName: string, totalPoints: number) => ({
  displayName,
  totalPoints
})
const stage = (levelString: string, bossName: string, gold: string) => ({
  rarity: 'Legendary',
  set: Number(levelString[1]) - 1,
  levelString,
  bossName,
  gold,
  goldValue: 2_810_000,
  silver: '',
  bronze: '',
  mostDamage: '',
  sideBoss1: '',
  sideBoss2: '',
  biggestHit: ''
})

function awards(over: Record<string, unknown> = {}) {
  return {
    playerPoints: [player('Varkesh', 22), player('Morrwyn', 16)],
    setWinners: [
      stage('L1', 'Tervigon', 'Varkesh'),
      stage('L2', 'Mortarion', 'Morrwyn'),
      stage('L3', 'Ghazghkull', 'Varkesh')
    ],
    seasonAwards: {
      topKiller: { player: 'Morrwyn', value: 1 },
      bestBomber: null,
      worstBomb: null,
      almostHadHim: {
        player: 'Quill',
        boss: 'L2',
        enemy: 'Mortarion',
        hpLeft: 1284
      },
      tokenEfficiency: { player: 'Varkesh', ratio: 2_530_000 },
      mostImproved: { player: 'Tessaly', improvementPct: 38.2 }
    },
    missingUsage: false,
    improvementUnavailable: false,
    ...over
  } as unknown as VOTLWData
}

const poster = (name: string, title = name): Poster => ({
  title,
  file: { name, data: new Blob(['x']) }
})

const recap = (over: Partial<GuildRecap> = {}): GuildRecap => ({
  guild: 'Ferrum Wardens',
  season: 42,
  color: 0x123456,
  awardsLink: 'https://example.com/votlw?season=42',
  raidLink: 'https://example.com/dashboard?season=42',
  totals: { tokens: 390, damage: 678_600_000, loops: 3 },
  awards: awards(),
  label: (name) => name,
  trophy: poster('awards.png'),
  snapshots: [
    poster('bosses.png'),
    poster('standings-1.png', 'Member standings')
  ],
  ...over
})

const text = (message: ReturnType<typeof guildMessage>) =>
  JSON.stringify(message.payload)

describe('guildMessage', () => {
  it('opens with the result and attaches every picture once', () => {
    const { payload, files } = guildMessage(recap())
    expect(payload.content).toBe(
      '**Ferrum Wardens finished Season 42** with 678.6M damage.\n**Varkesh** wins Veteran of the Long War, the top award, by 6 points.'
    )
    const names = files.map(({ name }) => name)
    expect(names).toEqual(['awards.png', 'bosses.png', 'standings-1.png'])
    expect(payload.embeds?.flatMap(({ image }) => image?.url ?? [])).toEqual(
      names.map((name) => 'attachment://' + name)
    )
  })

  it('lists each boss hardest first and words each honor', () => {
    const fields = guildMessage(recap()).payload.embeds?.[1]?.fields
    expect(fields?.[0]?.value).toMatch(
      /^- L3 .+ · \*\*Varkesh\*\*, 2\.81M\n- L2 .+ · \*\*Morrwyn\*\*, 2\.81M\n- L1 .+ · \*\*Varkesh\*\*, 2\.81M$/
    )
    expect(fields?.[1]?.name).toBe('Season honors')
    expect(fields?.[1]?.value.replace(/\u00a0/g, ' ')).toBe(
      [
        '- Death Dealer · **Morrwyn**, 1 finishing hit',
        '- Machine Spirit · **Varkesh**, 2.53M per token',
        '- Rising Star · **Tessaly**, average hit up 38.2% on last season',
        '- So Close · **Quill**, left Mortarion on 1,284 HP',
        '[See every award and how points work](https://example.com/votlw?season=42)'
      ].join('\n')
    )
    expect(fields?.[1]?.value).toContain('1\u00a0finishing\u00a0hit')
  })

  it('names the side boss a player nearly beat, not the main boss', () => {
    const { seasonAwards } = awards()
    const honors = (near: object) =>
      text(
        guildMessage(
          recap({
            awards: awards({
              seasonAwards: {
                ...seasonAwards,
                almostHadHim: { ...seasonAwards?.almostHadHim, ...near }
              }
            })
          })
        )
      ).replace(/\u00a0/g, ' ')
    expect(honors({ enemy: 'Rotbone' })).toContain('left Rotbone on 1,284 HP')
    expect(honors({ enemy: '' })).toContain('left L2 on 1,284 HP')
  })

  it('never words a provisional result as final, and says why', () => {
    const { content } = guildMessage(
      recap({ awards: awards({ missingUsage: true }) })
    ).payload
    expect(content).toMatch(
      /\n\nProvisional: we couldn’t check .+, so .+ may change\.$/
    )
    expect(content).toContain('**Varkesh** leads Veteran of the Long War')
    expect(content).not.toContain('wins')
  })

  it('names the tiebreak only when points are level', () => {
    const level = [player('Varkesh', 22), player('Morrwyn', 22)]
    expect(
      guildMessage(recap({ awards: awards({ playerPoints: level }) })).payload
        .content
    ).toContain('the top award, on a tiebreak.')
  })

  it('says so, with a way to learn more, when nobody scored', () => {
    const { payload } = guildMessage(
      recap({
        trophy: undefined,
        awards: awards({ playerPoints: [], setWinners: [], seasonAwards: null })
      })
    )
    expect(payload.content).toBe(
      '**Ferrum Wardens finished Season 42** with 678.6M damage.'
    )
    expect(payload.embeds?.[0]?.description).toBe(
      'No one scored award points this season.\n[See how points work](https://example.com/votlw?season=42)'
    )
    expect(payload.embeds?.map(({ title }) => title)).toEqual([
      'Season 42 awards',
      'Raid results',
      'Member standings'
    ])
  })

  it('lists the podium in text when the pictures could not be drawn', () => {
    const { payload, files } = guildMessage(
      recap({ trophy: undefined, snapshots: [] })
    )
    expect(files).toEqual([])
    expect(payload.embeds?.[0]?.fields?.[0]).toEqual({
      name: 'Veteran of the Long War',
      value: '1. **Varkesh** · 22 points\n2. **Morrwyn** · 16 points'
    })
    expect(payload.embeds?.at(-1)?.title).toBe('Raid results')
    expect(payload.embeds?.at(-1)?.description).toContain(
      '[See boss results and member standings](https://example.com/dashboard?season=42)'
    )
    expect(JSON.stringify(payload)).not.toContain('attachment://')
  })

  it('cannot ping anyone or break formatting through a name', () => {
    const message = guildMessage(
      recap({ guild: '@everyone **A**', label: (name) => '<@1>_' + name })
    )
    expect(message.payload.allowed_mentions).toEqual({ parse: [] })
    expect(text(message)).not.toMatch(/@everyone|<@1>/)
    expect(safeName('[a](b)\u202e*')).toBe('\\[a\\]\\(b\\) \\*')
    expect(Array.from(safeName('x'.repeat(200)))).toHaveLength(48)
  })

  it('stays inside Discord limits with the longest names', () => {
    const winners = Array.from({ length: 30 }, (_, i) =>
      stage('L' + (i + 1), 'Mortarion', '_'.repeat(60) + i)
    )
    const { embeds } = guildMessage(
      recap({
        awards: awards({ setWinners: winners }),
        label: (name) => '_'.repeat(60) + name
      })
    ).payload
    for (const { value } of embeds?.flatMap(({ fields }) => fields ?? []) ?? [])
      expect(value.length).toBeLessThanOrEqual(1024)
  })
})

describe('clusterMessage', () => {
  const guild = (name: string, damage: number): ClusterGuild => ({
    name,
    tokens: 100,
    damage,
    members: 30,
    winner: { name: name + ' ace', points: 12.5, provisional: false },
    top: { name: name + ' star', damage: damage / 10 }
  })
  const base = {
    cluster: 'Iron Concord',
    season: 42,
    color: 1,
    link: 'https://example.com/leaderboards',
    late: [],
    label: (name: string) => name
  }

  it('ranks the guilds and credits each winner', () => {
    const { payload, files } = clusterMessage({
      ...base,
      guilds: [guild('First', 3e8), guild('Second', 2e8)],
      trophy: poster('top-guilds.png')
    })
    expect(payload.content).toBe(
      '**The Iron Concord cluster finished Season 42** with 500M damage. 60 players used 200 tokens.'
    )
    expect(files.map(({ name }) => name)).toEqual(['top-guilds.png'])
    expect(payload.embeds?.[1]).toMatchObject({
      title: 'Guild standings',
      description:
        'Each guild’s Veteran of the Long War, the top award, is listed under it.\n1. **First**, 300M\n   Veteran: First ace\n2. **Second**, 200M\n   Veteran: Second ace',
      url: 'https://example.com/leaderboards'
    })
    expect(payload.embeds?.[1]?.fields).toMatchObject([
      {
        name: 'Most damage by a player',
        value: '**First star** of First\n30M damage'
      },
      { name: 'Best damage per token', value: '**First**\n3M per token' }
    ])
  })

  it('marks only the winners that may still change, and says why', () => {
    const late = guild('Second', 2e8)
    const { embeds } = clusterMessage({
      ...base,
      guilds: [
        guild('First', 3e8),
        { ...late, winner: { ...late.winner!, provisional: true } }
      ]
    }).payload
    const description = embeds?.[0]?.description
    expect(description?.match(/Veteran: .*$/gm)).toEqual([
      'Veteran: First ace',
      'Veteran: Second ace (provisional)'
    ])
    expect(description).toMatch(
      /\n\nThe Veteran in Second is provisional and may change: we couldn’t check .+\.$/
    )
  })

  it.each([
    [['Third'], '**Third**, so some of its damage'],
    [
      ['Third', 'Fo*rth'],
      '**Third** and **Fo\\*rth**, so some of their damage'
    ],
    [
      ['A', 'B', 'C', 'D', 'E'],
      '**A**, **B**, **C** and 2 other guilds, so some of their damage'
    ]
  ])('names guilds without final results: %j', (late, words) => {
    const { payload } = clusterMessage({
      ...base,
      late,
      guilds: [guild('First', 3e8)]
    })
    expect(payload.content).toContain(
      `used 100 tokens.\n\nIncomplete: we don’t have final results from ${words} may be missing.`
    )
  })

  it('leaves the award out when no guild has a winner', () => {
    const { embeds } = clusterMessage({
      ...base,
      guilds: [{ ...guild('First', 3e8), winner: undefined }]
    }).payload
    expect(embeds?.[0]?.description).toBe('1. **First**, 300M')
    expect(JSON.stringify(embeds)).not.toContain('Veteran')
  })

  it('does not repeat “The” for a cluster whose name starts with it', () => {
    const { payload } = clusterMessage({
      ...base,
      cluster: 'The Iron Concord',
      guilds: [guild('First', 3e8)]
    })
    expect(payload.content).toContain('**The Iron Concord cluster finished')
  })

  it('reads well for one guild in a cluster already called a cluster', () => {
    const { payload, files } = clusterMessage({
      ...base,
      cluster: 'Iron Cluster',
      guilds: [guild('Only', 1e8)]
    })
    expect(payload.content).toBe(
      '**The Iron Cluster finished Season 42** with 100M damage. 30 players used 100 tokens.'
    )
    expect(files).toEqual([])
  })

  it('stays inside Discord limits for a very large cluster', () => {
    const guilds = Array.from({ length: 60 }, () => guild('_'.repeat(60), 1e8))
    const { embeds } = clusterMessage({ ...base, guilds }).payload
    const size = embeds?.reduce(
      (sum, { title = '', description = '', fields = [] }) =>
        sum +
        title.length +
        description.length +
        fields.reduce(
          (n, field) => n + field.name.length + field.value.length,
          0
        ),
      0
    )
    expect(size).toBeLessThan(6000)
    const description = embeds?.[0]?.description ?? ''
    expect(description.length).toBeLessThanOrEqual(4096)
    const listed = description.match(/^\d+\. /gm)?.length
    expect(description).toContain(`Showing the top ${listed} of 60 guilds.`)
  })
})
