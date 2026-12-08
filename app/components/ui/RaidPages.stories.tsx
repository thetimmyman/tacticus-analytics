import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import type { Rarity } from '@tacticus/app-core/rarity-utils'
import { BossSelectionControls } from '@/app/(dashboard)/leaderboards/components/boss-leaderboards/BossSelectionControls'
import type {
  BossSummary,
  RankBy
} from '@/app/(dashboard)/leaderboards/components/boss-leaderboards/model'
import { LapLedger } from '@/app/components/dashboard-summary/LapLedger'
import type { LapLedgerRow } from '@/app/components/dashboard-summary/model'

/**
 * Visual qualification fixtures for the compact raid pages: the Boss
 * Leaderboards toolbar and the dashboard lap ledger. Every name and figure is
 * invented. The column wrappers match the desktop shell: the content area is
 * the viewport minus the 240px sidebar at 1024px and above.
 */

const meta: Meta = {
  title: 'Raid/Compact pages',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

function Column({ width, children }: { width?: number; children: ReactNode }) {
  return (
    <div
      className="px-4 py-3"
      style={width ? { width, maxWidth: '100%' } : undefined}
      data-testid="story-column"
    >
      <div className="space-y-3">{children}</div>
    </div>
  )
}

const boss = (
  Name: string,
  rarity: string,
  set: number,
  encounterId: number
): BossSummary => ({ Name, tier: 7, set, rarity, encounterId })

const bossesByLevel: Record<string, BossSummary[]> = {
  M2: [boss('SampleMythicOne', 'Mythic', 1, 0)],
  M1: [boss('SampleMythicTwo', 'Mythic', 0, 0)],
  L5: [boss('SampleOneFive', 'Legendary', 4, 0)],
  L4: [boss('SampleOneFour', 'Legendary', 3, 0)],
  L3: [
    boss('SampleOneThree', 'Legendary', 2, 0),
    boss('SamplePrimeThree', 'Legendary', 2, 1)
  ],
  L2: [boss('SampleOneTwo', 'Legendary', 1, 0)],
  L1: [
    boss('SampleOneOne', 'Legendary', 0, 0),
    boss('SamplePrimeOne', 'Legendary', 0, 1)
  ]
}

function Toolbar({
  rarities = ['Legendary'],
  includeSinglePass = false,
  initialLevel = 'L3'
}: {
  rarities?: Rarity[]
  includeSinglePass?: boolean
  initialLevel?: string
}) {
  const [level, setLevel] = useState(initialLevel)
  const [selectedBoss, setSelectedBoss] = useState(
    'Legendary-2-0-SampleOneThree'
  )
  const [rankBy, setRankBy] = useState<RankBy>('max')
  const [stages, setStages] = useState(includeSinglePass)
  const [selected, setSelected] = useState<Rarity[]>(rarities)
  const levels = Object.keys(bossesByLevel)
  return (
    <BossSelectionControls
      contextLabel="Cluster: SAMPLE"
      season="104"
      bossCount={9}
      availableRarities={['Mythic', 'Legendary']}
      selectedRarities={selected}
      defaultRarities={['Legendary']}
      rarityCounts={{ Mythic: 2, Legendary: 7 }}
      onRaritiesChange={setSelected}
      onRaritiesReset={() => setSelected(['Legendary'])}
      singlePassStages={['L1', 'L2']}
      includeSinglePass={stages}
      onIncludeSinglePassChange={setStages}
      rankBy={rankBy}
      onRankByChange={setRankBy}
      levels={levels}
      activeLevel={level}
      bossesByLevel={bossesByLevel}
      selectedBossId={selectedBoss}
      onBossSelect={(id) => {
        setSelectedBoss(id)
        const next = levels.find((code) =>
          (bossesByLevel[code] ?? []).some(
            (entry) =>
              `${entry.rarity}-${entry.set}-${entry.encounterId}-${entry.Name}` ===
              id
          )
        )
        if (next) setLevel(next)
      }}
    />
  )
}

export const ToolbarDesktop: Story = {
  render: () => (
    <Column width={1200}>
      <Toolbar />
    </Column>
  )
}

/** 1024px viewport: the content column beside the sidebar is about 784px. */
export const Toolbar1024: Story = {
  render: () => (
    <Column width={784}>
      <Toolbar />
    </Column>
  )
}

export const ToolbarPhone: Story = {
  render: () => (
    <Column>
      <Toolbar rarities={['Mythic']} includeSinglePass />
    </Column>
  )
}

const rows: LapLedgerRow[] = [
  {
    lap: 1,
    bossesHit: 6,
    bossesInLap: 6,
    totalDamage: 412_600_000,
    tokens: 83,
    damagePerToken: 4_971_084,
    isCurrent: false
  },
  {
    lap: 2,
    bossesHit: 6,
    bossesInLap: 6,
    totalDamage: 398_100_000,
    tokens: 81,
    damagePerToken: 4_914_815,
    isCurrent: false
  },
  {
    lap: 3,
    bossesHit: 6,
    bossesInLap: 6,
    totalDamage: 430_900_000,
    tokens: null,
    damagePerToken: null,
    isCurrent: false
  },
  {
    lap: 4,
    bossesHit: 2,
    bossesInLap: 6,
    totalDamage: null,
    tokens: null,
    damagePerToken: null,
    isCurrent: true
  }
]

const ledger = (props: Partial<React.ComponentProps<typeof LapLedger>>) => (
  <LapLedger
    state="ready"
    rows={rows}
    season="104"
    rarities={['Legendary', 'Mythic']}
    {...props}
  />
)

export const LedgerPopulated: Story = {
  render: () => <Column width={1200}>{ledger({})}</Column>
}
export const LedgerPopulated1024: Story = {
  render: () => <Column width={784}>{ledger({})}</Column>
}
export const LedgerPhone: Story = {
  render: () => <Column>{ledger({})}</Column>
}
export const LedgerEmpty: Story = {
  render: () => <Column>{ledger({ rows: [] })}</Column>
}
export const LedgerUnavailable: Story = {
  render: () => <Column>{ledger({ state: 'unavailable' })}</Column>
}
export const LedgerLoading: Story = {
  render: () => <Column>{ledger({ state: 'loading', rows: [] })}</Column>
}
export const LedgerPastSeason: Story = {
  render: () => <Column>{ledger({ isLatestSeason: false })}</Column>
}
