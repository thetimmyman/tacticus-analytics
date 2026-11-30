import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import MowHint from './MowHint'
import MatchupsPanel from './MatchupsPanel'
import {
  META_SNAPSHOT,
  defenceTypes,
  matchupRate
} from '@/app/lib/war/meta-insights/meta-insights'
import type { MetaTeam, MetaTeamHero } from './types'

const MECH = [
  'admecMarshall',
  'admecDominus',
  'eldarMauganRa',
  'blackAbaddon',
  'eldarAutarch'
]
const GSC = [
  'genesKelermorph',
  'genesPrimus',
  'genesMagus',
  'tauMarksman',
  'emperLucius'
]
const CRIMJ = [
  'adeptCelestine',
  'tauCrisis',
  'genesPrimus',
  'bloodMephiston',
  'genesKelermorph'
]

function team(
  id: string,
  ids: string[],
  side: MetaTeam['side'] = 'offense',
  mow?: string
): MetaTeam {
  const heroes: MetaTeamHero[] = ids.map((unitId) => ({ unitId, role: 'core' }))
  if (mow) heroes.push({ unitId: mow, role: 'mow' })
  return {
    id,
    guild_code: 'G',
    name: id,
    side,
    priority: null,
    notes: null,
    use_against: null,
    heroes,
    created_at: '',
    updated_at: ''
  }
}

describe('MowHint', () => {
  it('suggests the better MoW and applies it for officers', async () => {
    const onUseMow = vi.fn().mockResolvedValue(undefined)
    const mech = team('Mech line', MECH, 'offense', 'necroReanimator')
    render(<MowHint team={mech} onUseMow={onUseMow} />)
    expect(screen.getByText('Mech')).toBeTruthy()
    expect(screen.getByText(/with Reanimator/)).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: /Use .* as the MoW for Mech line/ })
    )
    await waitFor(() =>
      expect(onUseMow).toHaveBeenCalledWith(mech, expect.any(String))
    )
    expect(onUseMow.mock.calls[0]?.[1]).not.toBe('necroReanimator')
  })

  it('shows no button without edit rights and nothing for unknown teams', () => {
    const { container, rerender } = render(
      <MowHint team={team('m', MECH, 'offense', 'necroReanimator')} />
    )
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<MowHint team={team('x', ['a', 'b', 'c', 'd', 'e'])} />)
    expect(container.textContent).toBe('')
  })
})

describe('MatchupsPanel', () => {
  it('ranks offense teams into the default defence, unknown teams last', () => {
    const enemy = defenceTypes()[0]!
    const mechRate = matchupRate('Mech', enemy)!.rate
    const gscRate = matchupRate('GSC', enemy)!.rate
    render(
      <MatchupsPanel
        offense={[
          team('Custom line', ['a', 'b', 'c', 'd', 'e']),
          team('Mech line', MECH),
          team('GSC line', GSC)
        ]}
        defense={[team('CRIMJ wall', CRIMJ, 'defense')]}
        readinessById={new Map()}
        usedByUnit={new Map()}
      />
    )
    const text = document.body.textContent ?? ''
    const order = ['GSC line', 'Mech line', 'Custom line'].sort(
      (a, b) => text.indexOf(a) - text.indexOf(b)
    )
    expect(order).toEqual(
      gscRate >= mechRate
        ? ['GSC line', 'Mech line', 'Custom line']
        : ['Mech line', 'GSC line', 'Custom line']
    )
    expect(screen.getAllByText('no data').length).toBeGreaterThan(0)
    expect(screen.getAllByText('CRIMJ wall').length).toBeGreaterThan(0)
  })
})

describe('snapshot', () => {
  it('only uses team types the classifier can produce', () => {
    const known = new Set([
      'CRIMJ',
      'Psy bomb',
      'Death Guard',
      'GSC',
      'Terminators',
      'Psykers',
      'Blood Angels',
      'Tyranids',
      'Orks',
      'Mech',
      'Titus wall',
      'Dark Angels',
      'Custodes',
      'Kharn / Howl',
      "T'au",
      'Imperial summons'
    ])
    const used = [
      ...Object.keys(META_SNAPSHOT.attackMow),
      ...Object.keys(META_SNAPSHOT.defenceMow),
      ...Object.keys(META_SNAPSHOT.matchups),
      ...Object.values(META_SNAPSHOT.matchups).flatMap(Object.keys),
      ...Object.keys(META_SNAPSHOT.levelHolds)
    ]
    expect(used.filter((t) => !known.has(t))).toEqual([])
  })
})
