import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@/app/components/playerstats/state'
import { usePlayerSelection } from '@/app/components/playerstats/hooks/usePlayerSelection'

function selection() {
  const state = createInitialState({
    player: 'Example Cedar',
    guild: 'EXAMPLE',
    season: '112'
  })
  const dispatch = vi.fn()
  const view = renderHook(() =>
    usePlayerSelection({
      state,
      dispatch,
      isRestricted: false,
      initialSearch: 'Example Cedar',
      selectedSeason: '112',
      selectedGuild: 'EXAMPLE',
      userDisplayName: 'Example Atlas'
    })
  )
  return {
    dispatch,
    select: (next: string) => act(() => view.result.current.selectPlayer(next))
  }
}

describe('Player report selection', () => {
  it('keeps a loaded report when choosing the current player again', () => {
    const { select, dispatch } = selection()
    select('Example Cedar')
    expect(dispatch).not.toHaveBeenCalled()
  })
  it('clears the previous report before loading a different member', () => {
    const { select, dispatch } = selection()
    select('Example River')
    expect(dispatch.mock.calls.map(([a]) => a.type)).toEqual([
      'RESET_FOR_SEARCH',
      'SELECT_PLAYER'
    ])
  })
})
