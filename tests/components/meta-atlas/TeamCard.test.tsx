import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EncounterColumn } from '@/app/(dashboard)/meta-atlas/components/EncounterColumn'
import { atlasFight } from '@/tests/unit/meta/atlas-recommendation'

const show = (fight: ReturnType<typeof atlasFight>) =>
  render(
    <EncounterColumn
      bossData={fight}
      encounterLabel="Main Boss"
      heroMappings={new Map()}
    />
  )

const alpha = {
  team_hash: 'a',
  team_composition: 'Alpha, Beta, Gamma, Delta, Epsilon + Machine',
  typical_damage: 600_000
}
const beta = {
  team_hash: 'b',
  team_composition: 'Alpha, Beta, Gamma, Delta, Zeta + Machine',
  typical_damage: 590_000
}
const wide = { typical_low: 500_000, typical_high: 700_000 }

describe('a fight’s lineups', () => {
  it('calls no winner when the ranges cannot separate the lineups', () => {
    show(
      atlasFight([
        { ...alpha, ...wide },
        { ...beta, ...wide }
      ])
    )
    expect(
      screen.getByText('Bring whichever you have built best.')
    ).toBeTruthy()
    expect(screen.getByText('May be just as good')).toBeTruthy()
    expect(screen.getByText('About the same')).toBeTruthy()
    expect(screen.getByText('No Epsilon? Use Zeta')).toBeTruthy()
    expect(screen.getByText('Alpha: no tested replacement')).toBeTruthy()
    expect(screen.getByText('Machine: no tested replacement')).toBeTruthy()
  })

  it('names a winner and states how far behind the other one is', () => {
    show(atlasFight([alpha, { ...beta, typical_damage: 480_000 }]))
    expect(screen.getByText('Bring the top lineup.')).toBeTruthy()
    expect(screen.getByText('20% less damage')).toBeTruthy()
  })

  it('never ranks a lineup with under ten players', () => {
    show(
      atlasFight([
        { ...alpha, typical_damage: null, players: 4, run_median: 900_000 }
      ])
    )
    expect(screen.getByText('Too early to call.')).toBeTruthy()
    const card = screen.getByRole('article')
    expect(within(card).getByText('Not ranked')).toBeTruthy()
    expect(within(card).getByText('Under 10 players')).toBeTruthy()
    expect(within(card).getAllByText(/900k/i).length).toBeGreaterThan(0)
  })

  it('says nothing is ranked however many lineups there are', () => {
    show(
      atlasFight(
        Array.from({ length: 25 }, (_, i) => ({
          team_hash: `t${i}`,
          typical_damage: null,
          players: null,
          run_median: 900_000
        }))
      )
    )
    expect(screen.getByText('Too early to call.')).toBeTruthy()
  })

  it('does not call a filtered team the winner', () => {
    const fight = atlasFight([alpha, { ...beta, typical_damage: 480_000 }])
    show({ ...fight, recommendations: fight.recommendations.slice(1) })
    expect(screen.getByText('Another team does better here.')).toBeTruthy()
  })

  it('warns about a small group of players', () => {
    show(atlasFight([{ ...alpha, players: 12 }]))
    expect(screen.getByText('Only 12 players')).toBeTruthy()
    expect(screen.getByText('Bring this one.')).toBeTruthy()
  })

  it('links a main boss to its replays and a prime only to its playbook', () => {
    const { unmount } = show(atlasFight([alpha]))
    expect(
      screen.getByRole('link', { name: /Find replays/ }).getAttribute('href')
    ).toBe('/replays?boss=magnus&difficulty=M3&board=GB_Magnus_04')
    unmount()
    show(atlasFight([alpha], { encounter_index: 1 }))
    expect(screen.queryByRole('link', { name: /Find replays/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Open playbook/ })).toBeTruthy()
  })
})
