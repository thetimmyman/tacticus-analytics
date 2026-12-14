import { goalsStorageKey } from '@/app/lib/goals/storage'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import AchievementsClient from '@/app/(dashboard)/achievements/AchievementsClient'
import {
  buildCollection,
  type AwardCollection
} from '@/app/lib/achievements/collection'

vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (name?: string) => name ?? '' })
}))

const players = [
  {
    playerId: 'example-self',
    displayName: 'Demo caller',
    role: 'officer',
    guildCode: 'EXAMPLE',
    isSelf: true
  },
  {
    playerId: 'example-member',
    displayName: 'Demo member',
    role: 'member',
    guildCode: 'EXAMPLE',
    claimed: false
  }
]
function renderPage() {
  return render(
    <AchievementsClient
      players={players}
      initialPlayerId="example-self"
      viewerGuildLabel="Example guild"
      canSelectPlayers
    />
  )
}
function payload(isSelf = true): AwardCollection {
  return {
    ...buildCollection({ totalDamage: isSelf ? 4999999 : 5000000 }, new Map()),
    targetPlayer: {
      playerId: isSelf ? 'example-self' : 'example-member',
      displayName: isSelf ? 'Demo caller' : 'Demo member',
      isSelf
    }
  }
}
function response(data: unknown) {
  return { ok: true, json: async () => data }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
describe('showing achievement progress', () => {
  it('does not flash empty values or replace a new selection with a late response', async () => {
    let resolveOld!: (result: unknown) => void
    const old = new Promise((resolve) => {
      resolveOld = resolve
    })
    const fetcher = vi
      .fn()
      .mockReturnValueOnce(old)
      .mockResolvedValueOnce(response(payload(false)))
    vi.stubGlobal('fetch', fetcher)
    renderPage()
    expect(screen.getByText(/Loading achievements/)).toBeInTheDocument()
    expect(screen.queryByText('0 points')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Player' }), {
      target: { value: 'example-member' }
    })
    const summary = await screen.findByRole('region', {
      name: 'Achievement progress'
    })
    expect(summary).toHaveTextContent('Demo member')
    expect(fetcher.mock.calls[0]?.[1].signal.aborted).toBe(true)
    await act(async () => {
      resolveOld(response(payload()))
      await old
    })
    expect(
      screen.getByRole('region', { name: 'Achievement progress' })
    ).toHaveTextContent('Demo member')
    expect(fetcher.mock.calls[1]?.[0]).toContain('playerId=example-member')
    expect(fetcher.mock.calls[1]?.[0]).toContain('view=collection')
  })
  it('rejects a different player and offers retry without leaking a stale score', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(response(payload(false)))
        .mockResolvedValueOnce(response(payload()))
    )
    renderPage()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('region', { name: 'Achievement progress' })
    ).toHaveTextContent('Demo caller')
  })
  it('distinguishes a missing profile and missing history from an empty collection', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(response({ targetPlayer: null }))
        .mockResolvedValueOnce(
          response({ ...payload(false), historyUnavailable: true })
        )
    )
    renderPage()
    expect(
      await screen.findByRole('link', { name: 'Link player profile' })
    ).toHaveAttribute('href', '/onboarding/claim')
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Player' }), {
      target: { value: 'example-member' }
    })
    expect(
      await screen.findByText(/Saved unlocks are unavailable/)
    ).toBeInTheDocument()
    expect(
      screen.getByRole('article', { name: 'Total Damage achievement' })
    ).toBeInTheDocument()
  })
  it('finds the matching tier in a long series and keeps an exact remaining amount', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(payload())))
    renderPage()
    const card = await screen.findByRole('article', {
      name: 'Total Damage achievement'
    })
    expect(card).toHaveTextContent('1 left')
    expect(card).toHaveTextContent('2 awards')
    const search = screen.getByRole('searchbox', {
      name: 'Search achievements'
    })
    fireEvent.change(search, { target: { value: '900,000,000' } })
    expect(card).toHaveTextContent('Total Damage 900M')
    fireEvent.click(within(card).getByRole('button'))
    const dialog = await screen.findByRole('dialog', { name: 'Total Damage' })
    expect(dialog).toHaveTextContent('900,000,000')
    expect(
      within(dialog).getByRole('combobox', { name: 'Selected tier' })
    ).toHaveValue('182')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next target' }))
    expect(
      within(dialog).getByRole('combobox', { name: 'Selected tier' })
    ).toHaveValue('1')
    expect(dialog).toHaveTextContent('Damage Milestone II')
    expect(dialog).toHaveTextContent('Total Damage 5M')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.change(search, { target: { value: 'nothing here' } })
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getAllByRole('article')).toHaveLength(42)
  })
})

it('offers a private editable award goal only for the viewer and waits for an explicit save', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response(payload()))
    .mockResolvedValueOnce(response(payload(false)))
  vi.stubGlobal('fetch', fetcher)
  const key = goalsStorageKey('example-award-viewer')
  localStorage.removeItem(key)
  render(
    <AchievementsClient
      viewerUserId="example-award-viewer"
      initialPlayerId="example-self"
      players={players}
      viewerGuildLabel="Example guild"
      canSelectPlayers
    />
  )
  const show = async () =>
    fireEvent.click(
      within(
        await screen.findByRole('article', { name: 'Total Damage achievement' })
      ).getByRole('button')
    )
  await show()
  fireEvent.click(screen.getByRole('button', { name: 'Set as goal' }))
  const draft = await screen.findByRole('dialog', { name: 'Add a goal' })
  expect(within(draft).getByLabelText('Target')).toHaveValue('5000000')
  expect(within(draft).getByLabelText('Current')).toHaveValue('4999999')
  expect(localStorage.getItem(key)).toBeNull()
  fireEvent.click(within(draft).getByRole('button', { name: 'Cancel' }))
  expect(localStorage.getItem(key)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Set as goal' }))
  fireEvent.change(screen.getByLabelText('Title'), {
    target: { value: 'Personal target' }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
  expect(
    await screen.findByRole('link', { name: 'View goals' })
  ).toHaveAttribute('href', '/goals')
  expect(JSON.parse(localStorage.getItem(key)!).goals).toMatchObject([
    { title: 'Personal target', target: 5000000, current: 4999999, done: false }
  ])
  expect(fetcher).toHaveBeenCalledTimes(1)
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Player' }), {
    target: { value: 'example-member' }
  })
  await show()
  expect(screen.queryByRole('button', { name: 'Set as goal' })).toBeNull()
  localStorage.removeItem(key)
})
