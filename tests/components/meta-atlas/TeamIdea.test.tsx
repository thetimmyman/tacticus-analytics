import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RaritySetRow } from '@/app/(dashboard)/meta-atlas/components/RaritySetRow'
import type { BossData } from '@/app/(dashboard)/meta-atlas/types'

vi.mock(
  '@/app/(dashboard)/meta-atlas/components/PersonalPotentialView',
  () => ({
    PersonalPotentialView: ({
      data,
      hasBattleHistory
    }: {
      data: BossData
      hasBattleHistory: boolean
    }) => (
      <p>
        {data.boss_name} plan · {hasBattleHistory ? 'history' : 'roster'}
      </p>
    )
  })
)

const main: BossData = {
  boss_type: 'Example',
  boss_name: 'Boss',
  boss_lookup_name: 'example',
  rarity_set: 'M2',
  encounter_index: 0,
  loading: false,
  error: null,
  recommendations: [],
  best_buildable_team: 'One,Two',
  current_team: 'Two,Three'
}
const prime = {
  ...main,
  boss_name: 'First',
  encounter_index: 1,
  best_buildable_team: 'Four,Five'
}
describe('Team Ideas', () => {
  it('shows the selected fight, opens its plan on request and resets details between fights', () => {
    render(
      <RaritySetRow
        raritySet="M2"
        bossName="Boss"
        bossType="Example"
        main={main}
        prime1={prime}
        prime2={null}
        heroMappings={new Map()}
        rosterEntries={[]}
        viewMode="personal"
        personalizationLoading={false}
        historyTeam={{
          current_team: 'Two,Three',
          rarity_set: 'M2',
          encounter_index: 1
        }}
        hasRoster
      />
    )
    expect(screen.queryByText(/plan ·/)).toBeNull()
    expect(
      screen
        .getByRole('radio', { name: 'Prime 1' })
        .getAttribute('aria-checked')
    ).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: 'Main' }))
    fireEvent.click(screen.getByRole('button', { name: /Open plan/ }))
    expect(screen.getByText('Boss plan · roster')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Prime 1' }))
    expect(screen.queryByText(/plan ·/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Open plan/ }))
    expect(screen.getByText('First plan · history')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Close plan/ }))
    expect(screen.queryByText(/plan ·/)).toBeNull()
  })
})
