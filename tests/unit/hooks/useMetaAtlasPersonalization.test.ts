import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const usePlayerCurrentTeams = vi.hoisted(() => vi.fn())

vi.mock('@/app/(dashboard)/meta-atlas/hooks/usePlayerCurrentTeams', () => ({
  usePlayerCurrentTeams
}))

import { useMetaAtlasPersonalization } from '@/app/(dashboard)/meta-atlas/hooks/useMetaAtlasPersonalization'

describe('useMetaAtlasPersonalization', () => {
  beforeEach(() => {
    usePlayerCurrentTeams.mockReset()
    usePlayerCurrentTeams.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetched: false,
      isError: false
    })
  })

  it('defers current-team personalization until its view is enabled', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useMetaAtlasPersonalization({
          season: '106',
          canPersonalize: true,
          enabled,
          rosterEntries: [],
          rosterSignature: '',
          rosterNames: []
        }),
      { initialProps: { enabled: false } }
    )

    expect(usePlayerCurrentTeams).toHaveBeenLastCalledWith('106', false)
    expect(result.current.personalizedEnabled).toBe(false)
    expect(result.current.personalizedPayload).toBeUndefined()

    rerender({ enabled: true })
    expect(usePlayerCurrentTeams).toHaveBeenLastCalledWith('106', true)
  })
  it('refreshes the plan when the representative team moves to a different stage or encounter', () => {
    const read = (rarity_set: string, encounter_index: number) =>
      usePlayerCurrentTeams.mockReturnValue({
        data: {
          current_teams: [
            {
              boss_type: 'Example',
              current_team: 'Hero One',
              current_team_hash: 'one',
              rarity_set,
              encounter_index
            }
          ]
        },
        isFetched: true,
        isLoading: false,
        isError: false
      })
    read('L1', 0)
    const { result, rerender } = renderHook(() =>
      useMetaAtlasPersonalization({
        season: '106',
        canPersonalize: true,
        rosterEntries: ['Hero One'],
        rosterSignature: 'example',
        rosterNames: ['Hero One']
      })
    )
    const first = result.current.personalizedPayload?.key
    read('M1', 0)
    rerender()
    const second = result.current.personalizedPayload?.key
    expect(second).not.toEqual(first)
    read('M1', 1)
    rerender()
    expect(result.current.personalizedPayload?.key).not.toEqual(second)
  })
})
