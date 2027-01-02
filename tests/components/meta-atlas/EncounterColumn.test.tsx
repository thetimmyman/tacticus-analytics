import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EncounterColumn } from '@/app/(dashboard)/meta-atlas/components/EncounterColumn'
import { atlasFight } from '@/tests/unit/meta/atlas-recommendation'

const fight = atlasFight([
  {
    team_hash: 'best',
    team_composition: 'Alpha, Bravo, Charlie, Delta, Echo',
    typical_damage: 2000
  },
  {
    team_hash: 'second',
    team_composition: 'Alpha, Bravo, Charlie, Delta, Foxtrot',
    typical_damage: 1000
  }
])
const show = (bossData: typeof fight) =>
  render(
    <EncounterColumn
      bossData={bossData}
      encounterLabel="Main boss"
      heroMappings={new Map()}
    />
  )

describe('EncounterColumn replacements', () => {
  it('names a replacement for the best lineup', () => {
    show(fight)
    expect(screen.getByText(/No Echo\?/)).toBeInTheDocument()
  })

  it('offers none when a filter hides the lineup they belong to', () => {
    show({ ...fight, recommendations: fight.recommendations.slice(1) })
    expect(screen.queryByText(/No \w+\?/)).not.toBeInTheDocument()
    expect(screen.queryByText(/no tested replacement/)).not.toBeInTheDocument()
  })
})
