import type { Meta, StoryObj } from '@storybook/react-vite'
import { RosterUnitsView } from '@/app/(dashboard)/roster/components/RosterUnitsView'
import type { ProcessedRosterUnit } from '@/app/(dashboard)/roster/_lib/process-units'
import type { RosterFiltersApi } from '@/app/(dashboard)/roster/_lib/useRosterFilters'

/**
 * Roster unit level chip and active/passive ability badges, with invented units.
 * Render at 390px (portrait grid) and 1440px (table), in a dark and a light theme.
 */

const meta: Meta = {
  title: 'Roster/Level and ability badges',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const NAMES = [
  'Example Unit One',
  'Sample Unit With A Deliberately Long Name',
  'Test Unit Three',
  'Demo Unit Four',
  'Mock Unit Five',
  'Placeholder Six',
  'Invented Unit Seven',
  'Sample Unit Eight',
  'Example Unit Nine',
  'Test Unit Ten'
]

const UNITS: ProcessedRosterUnit[] = NAMES.map((name, index) => ({
  id: `sample-unit-${index + 1}`,
  name,
  faction: 'Ultramarines',
  grandAlliance: 'Imperial',
  progressionIndex: 3 + index,
  xp: 0,
  xpLevel: 60 - index * 4,
  rank: 1 + (index % 9),
  shards: 20 + index * 30,
  // Last unit has no recorded abilities; the one before has an active level only.
  abilities:
    index === NAMES.length - 1
      ? []
      : index === NAMES.length - 2
        ? [{ id: 'active', level: 12 }]
        : [
            { id: 'active', level: 50 - index * 3 },
            { id: 'passive', level: 48 - index * 3 }
          ],
  rarity: index % 3 === 0 ? 'Epic' : index % 3 === 1 ? 'Rare' : 'Legendary',
  rarityColor: 'text-blue-400',
  iconUrl: null
}))

const rf = {
  sortField: 'rank',
  sortDirection: 'desc',
  handleSort: () => undefined
} as unknown as RosterFiltersApi

function Frame({ viewMode }: { viewMode: 'grid' | 'table' }) {
  return (
    <div className="mx-auto max-w-[1680px] space-y-3 p-3 sm:p-4">
      <RosterUnitsView
        units={UNITS}
        totalFilteredCount={UNITS.length}
        viewMode={viewMode}
        rf={rf}
      />
    </div>
  )
}

export const Grid: Story = { render: () => <Frame viewMode="grid" /> }
export const Table: Story = { render: () => <Frame viewMode="table" /> }
