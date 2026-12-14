import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/render'
import { PersonalPotentialContent } from '@/app/(dashboard)/meta-atlas/components/PersonalPotentialContent'
import type {
  BossData,
  BossRecommendation
} from '@/app/(dashboard)/meta-atlas/types'

const single = {
  id: 'example',
  composition: 'One, Two',
  damage_p90: 120000,
  meta_team: 'Example'
}
const data: BossData = {
  boss_name: 'Boss',
  boss_type: 'Boss',
  boss_lookup_name: 'boss',
  rarity_set: 'L1',
  encounter_index: 1,
  recommendations: [
    {
      season: '101',
      team_hash: 'example',
      team_composition: 'One, Two'
    } as BossRecommendation
  ],
  error: null,
  loading: false,
  best_buildable_team: single.composition,
  best_buildable_info: single,
  target_team: single.composition,
  target_team_info: single
}

function plan() {
  renderWithProviders(
    <PersonalPotentialContent
      data={data}
      heroMappings={new Map()}
      rosterEntries={[{ name: 'One', rank: 11, stars: 4 }]}
      hasBattleHistory={false}
      hasRoster
      strengthOverridesLookup={new Map([['Boss:Example', null]])}
    />
  )
}
afterEach(() => vi.unstubAllGlobals())

describe('Observed roster minimums', () => {
  it('retains a plan when a sample is temporarily unavailable and retries just the supporting read', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ unavailable: true, units: [] }))
      .mockResolvedValueOnce(
        Response.json({
          units: [
            {
              unit_id: 'One',
              min_rank_name: 'Gold I',
              min_rank_index: 12,
              min_stars: 3
            },
            {
              unit_id: 'Two',
              min_rank_name: 'Silver I',
              min_rank_index: 9,
              min_stars: 2
            }
          ],
          sample_hits: 45,
          sample_players: 19
        })
      )
    vi.stubGlobal('fetch', read)
    plan()
    fireEvent.click(await screen.findByRole('button', { name: 'Retry sample' }))
    expect(await screen.findByText('45 attacks · 19 players')).toBeTruthy()
    expect(screen.getByText('Below sample')).toBeTruthy()
    expect(screen.getByText('Not owned')).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(2)
    expect(
      read.mock.calls.every(([url]) => url === '/api/meta/team-floor')
    ).toBe(true)
  })
  it('separates pending and empty samples', async () => {
    let resolve!: (value: Response) => void
    const held = new Promise<Response>((done) => {
      resolve = done
    })
    const read = vi.fn(() => held)
    vi.stubGlobal('fetch', read)
    plan()
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Loading observed ranks…')).toBeTruthy()
    expect(screen.queryByText('No rank sample for this lineup.')).toBeNull()
    await act(async () =>
      resolve(Response.json({ units: [], sample_hits: 0, sample_players: 0 }))
    )
    expect(
      await screen.findByText('No rank sample for this lineup.')
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry sample' })).toBeNull()
  })
})
