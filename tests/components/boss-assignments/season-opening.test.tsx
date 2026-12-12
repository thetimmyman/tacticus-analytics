/** @vitest-environment happy-dom */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SeasonStartBoardView from '@/app/(dashboard)/boss-assignments/season-start/SeasonStartBoardView'
import { exampleOpening } from '../../../.storybook/fixtures/season-opening'
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

const button = (name: string | RegExp) => screen.getByRole('button', { name })
function setup(scene = 'officer') {
  const board = exampleOpening(scene)
  const props = {
    board,
    onClaim: vi.fn(),
    onRelease: vi.fn(),
    onRefresh: vi.fn()
  }
  const user = userEvent.setup()
  const view = render(<SeasonStartBoardView {...props} />)
  return { ...view, user, props, board }
}
describe('Opening bosses', () => {
  it('checks the open count against actual slots, then narrows the list using the keyboard', async () => {
    const { user } = setup()
    const all = screen.getByRole('radio', { name: 'All 15' })
    all.focus()
    await user.keyboard('{ArrowRight}')
    expect(
      screen.getByRole('radio', { name: 'Open 9' }).getAttribute('aria-checked')
    ).toBe('true')
    expect(screen.queryByText('Example Cedar')).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Claim / })).toHaveLength(9)
    await user.keyboard('{End}')
    expect(screen.queryByRole('button', { name: /^Claim / })).toBeNull()
    expect(screen.getByText('Example Cedar')).toBeTruthy()
  })
  it('lets a roster member take an open boss directly but never assign a peer', async () => {
    const { props, user, board } = setup('member')
    await user.click(button('Claim U1 Hive Tyrant'))
    expect(props.onClaim).toHaveBeenCalledWith(board.slots[0])
    expect(screen.queryByRole('button', { name: /Assign|Clear/ })).toBeNull()
  })
  it('keeps a personal release available while browsing only free slots', async () => {
    const { props, user } = setup('claimed')
    await user.click(screen.getByRole('radio', { name: 'Open 9' }))
    expect(screen.queryByRole('button', { name: /^Claim / })).toBeNull()
    await user.click(button('Release U2 Mortarion'))
    expect(props.onRelease).toHaveBeenCalledWith()
  })
  it('retains a read-only view when the viewer has no player', () => {
    setup('observer')
    expect(
      screen.queryByRole('button', { name: /Claim|Assign|Clear|Release/ })
    ).toBeNull()
    expect(screen.getByText(/not on this guild/i)).toBeTruthy()
  })
  it('offers free peers, checks the actual member and boss, and waits for confirmation', async () => {
    const { props, user, board } = setup()
    await user.click(button('Assign U1 Hive Tyrant'))
    const picker = within(screen.getByRole('dialog'))
    expect(picker.queryByText('Example Cedar')).toBeNull()
    expect(picker.queryByText('Example Atlas')).toBeNull()
    await user.type(picker.getByRole('searchbox'), 'mo')
    await user.click(picker.getByRole('radio', { name: 'Example Moon' }))
    expect(props.onClaim).not.toHaveBeenCalled()
    await user.click(picker.getByRole('button', { name: 'Assign boss' }))
    expect(props.onClaim).toHaveBeenCalledWith(
      board.slots[0],
      'example-member-14'
    )
  })
  it('withdraws a choice when a member takes another slot while the picker is open', async () => {
    const { user, props, board, rerender } = setup()
    await user.click(button('Assign U1 Hive Tyrant'))
    const picker = within(screen.getByRole('dialog'))
    await user.click(picker.getByRole('radio', { name: 'Example Moon' }))
    const claims = [
      ...board.claims,
      {
        ...board.slots[2]!,
        playerId: 'example-member-14',
        playerName: 'Example Moon',
        assigned: false
      }
    ]
    rerender(<SeasonStartBoardView {...props} board={{ ...board, claims }} />)
    expect(picker.getByRole('alert').textContent).toMatch(
      /no longer available/i
    )
    expect(
      picker
        .getByRole('button', { name: 'Assign boss' })
        .hasAttribute('disabled')
    ).toBe(true)
    expect(props.onClaim).not.toHaveBeenCalled()
  })
  it.each(['claim', 'season', 'changed boss', 'role', 'stale'])(
    'retires outdated assignments on %s changes',
    async (reason) => {
      const { user, props, board, rerender } = setup()
      await user.click(button('Assign U1 Hive Tyrant'))
      const next = { ...board }
      if (reason === 'claim')
        next.claims = [
          ...board.claims,
          { ...board.claims[0]!, ...board.slots[0]! }
        ]
      if (reason === 'season') next.season++
      if (reason === 'changed boss')
        next.slots = [
          { ...board.slots[0]!, bossName: 'Riptide' },
          ...board.slots.slice(1)
        ]
      if (reason === 'role') next.canManage = false
      rerender(
        <SeasonStartBoardView
          {...props}
          board={next}
          stale={reason === 'stale'}
        />
      )
      expect(screen.queryByRole('button', { name: 'Assign boss' })).toBeNull()
      expect(screen.getByRole('alert').textContent).toMatch(/changed|refresh/i)
      expect(props.onClaim).not.toHaveBeenCalled()
    }
  )
  it('checks the holder on a clear and never clears a replacement', async () => {
    const { user, props, board, rerender } = setup()
    await user.click(button(/Clear U2 Mortarion/))
    expect(
      within(screen.getByRole('dialog')).getByText(/Example Cedar/)
    ).toBeTruthy()
    expect(props.onRelease).not.toHaveBeenCalled()
    rerender(
      <SeasonStartBoardView
        {...props}
        board={{ ...board, claims: board.claims.slice(1) }}
      />
    )
    expect(screen.queryByRole('button', { name: 'Clear claim' })).toBeNull()
    expect(props.onRelease).not.toHaveBeenCalled()
  })
  it('clears another claim only after confirmation', async () => {
    const { user, props } = setup()
    await user.click(button(/Clear U2 Mortarion/))
    await user.click(button('Clear claim'))
    expect(props.onRelease).toHaveBeenCalledWith('example-member-1')
  })
  it('keeps the last lineup on a failed refresh and returns the same error on a later attempt', async () => {
    const { user, props, rerender } = setup()
    rerender(<SeasonStartBoardView {...props} stale />)
    expect(screen.getByText('Example Cedar')).toBeTruthy()
    expect(button('Claim U1 Hive Tyrant').hasAttribute('disabled')).toBe(true)
    const problem = 'That boss is taken'
    rerender(<SeasonStartBoardView {...props} error={problem} />)
    await user.click(button('Refresh board'))
    expect(props.onRefresh).toHaveBeenCalled()
    rerender(<SeasonStartBoardView {...props} />)
    rerender(<SeasonStartBoardView {...props} error={problem} />)
    expect(screen.getByRole('alert').textContent).toContain(problem)
  })
})
