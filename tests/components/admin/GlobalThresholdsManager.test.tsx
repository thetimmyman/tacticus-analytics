import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GlobalThresholdsManager } from '@/app/(dashboard)/admin/feature-releases/GlobalThresholdsManager'

const item = {
  id: 'threshold-one',
  rarity: 'Legendary',
  strength_level: 'Strong',
  min_rank: 'Gold I',
  min_rank_index: 12,
  min_ability_active: 36,
  min_ability_passive: 34,
  notes: 'First version',
  updated_at: '2026-07-01T08:20:00.123456+00:00'
}
function setup(
  mode:
    | 'ok'
    | 'empty'
    | 'retry'
    | 'conflict'
    | 'lost'
    | 'invalid'
    | 'removed' = 'ok'
) {
  const latest = '2026-07-01T09:30:00.123Z'
  let current: typeof item | null = item
  let reads = 0
  const writes: { version: string | null; body: typeof item }[] = []
  const fetch = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      writes.push({ version: new Headers(init.headers).get('if-match'), body })
      if (writes.length === 1 && mode === 'conflict') {
        current = { ...item, notes: 'Another revision', updated_at: latest }
        return Response.json({}, { status: 409 })
      }
      if (mode === 'removed') {
        current = null
        return Response.json({}, { status: 409 })
      }
      if (mode === 'invalid')
        return Response.json({
          threshold: { ...item, ...body, id: 'different', updated_at: latest }
        })
      current = {
        ...item,
        ...body,
        updated_at: writes.length === 1 ? latest : '2026-07-01T11:30:00Z'
      }
      if (mode === 'lost') throw new Error('Lost response')
      return Response.json({ threshold: current })
    }
    if (mode === 'retry' && reads++ === 0)
      return Response.json({}, { status: 500 })
    return Response.json({
      thresholds: mode !== 'empty' && current ? [current] : []
    })
  })
  vi.stubGlobal('fetch', fetch)
  render(<GlobalThresholdsManager />)
  return { writes, latest, fetch }
}
afterEach(() => vi.unstubAllGlobals())

const action = (name: string) => screen.getByRole('button', { name })
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const review = () => fireEvent.click(action('Review changes'))
const confirm = () =>
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Save threshold'
    })
  )
async function edit() {
  const table = await screen.findByRole('table', {
    name: 'Global strength thresholds'
  })
  fireEvent.click(
    within(table).getByRole('button', { name: /^Edit Legendary Strong Gold I/ })
  )
  expect(
    screen.getByRole('heading', { name: 'Legendary · Strong' })
  ).toBeTruthy()
}
describe('Global strength thresholds', () => {
  it('distinguishes the empty set, keeps unset rows read-only and retries failures', async () => {
    const { fetch } = setup('retry')
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry thresholds' })
    )
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('button')).toHaveLength(1)
    expect(within(table).getAllByText('Not set')).toHaveLength(23)
    choose('Rarity', 'Legendary')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('never invents editable records', async () => {
    setup('empty')
    expect(
      await screen.findByText('No strength thresholds configured.')
    ).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
  it('requires review, pairs rank with index and preserves zero separately from no minimum', async () => {
    const { writes } = setup()
    await edit()
    expect(action('Review changes')).toBeDisabled()
    choose('Minimum rank', '13')
    choose('Active ability', '0')
    choose('Passive ability', '')
    review()
    const modal = within(screen.getByRole('dialog'))
    expect(modal.getByText('Gold II')).toBeTruthy()
    expect(modal.getByText('No minimum')).toBeTruthy()
    expect(modal.queryByText('First version')).toBeNull()
    fireEvent.click(modal.getByRole('button', { name: 'Cancel' }))
    expect(writes).toHaveLength(0)
    review()
    confirm()
    await screen.findByText(/Legendary Strong saved/)
    expect(writes).toEqual([
      {
        version: JSON.stringify(item.updated_at),
        body: {
          min_rank: 'Gold II',
          min_rank_index: 13,
          min_ability_active: 0,
          min_ability_passive: null,
          notes: 'First version'
        }
      }
    ])
  })
  it.each(['61', '2.5', '-1', '35x', '1e1'])(
    'rejects %s and focuses the affected field',
    async (value) => {
      const { writes } = setup()
      await edit()
      choose('Passive ability', value)
      review()
      expect(await screen.findByRole('alert')).toHaveTextContent('whole number')
      expect(screen.getByLabelText('Passive ability')).toHaveFocus()
      expect(writes).toHaveLength(0)
    }
  )
  it('protects drafts on cancel but exits an unchanged edit directly', async () => {
    const { writes } = setup()
    await edit()
    fireEvent.click(action('Cancel edit'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await edit()
    choose('Notes', 'Draft')
    fireEvent.click(action('Cancel edit'))
    fireEvent.click(action('Cancel'))
    expect(screen.getByLabelText('Notes')).toHaveValue('Draft')
    fireEvent.click(action('Cancel edit'))
    fireEvent.click(action('Discard changes'))
    await screen.findByRole('table')
    expect(writes).toHaveLength(0)
  })
  it('keeps a conflicting draft and applies only edited fields to the new version before a second review', async () => {
    const { writes, latest } = setup('conflict')
    await edit()
    choose('Active ability', '40')
    review()
    confirm()
    const keep = await screen.findByRole('button', { name: 'Reapply edits' })
    expect(action('Review changes')).toBeDisabled()
    expect(screen.getByLabelText('Active ability')).toHaveValue('40')
    fireEvent.click(keep)
    expect(screen.getByLabelText('Notes')).toHaveValue('Another revision')
    expect(writes).toHaveLength(1)
    review()
    confirm()
    await screen.findByText(/Legendary Strong saved/)
    expect(writes).toHaveLength(2)
    expect(writes[1]).toMatchObject({
      version: JSON.stringify(latest),
      body: { notes: 'Another revision', min_ability_active: 40 }
    })
  })
  it.each(['removed', 'lost', 'invalid'] as const)(
    'does not claim a save after a %s response',
    async (mode) => {
      const { writes } = setup(mode)
      await edit()
      choose('Notes', 'My edit')
      review()
      confirm()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      if (mode === 'lost')
        expect(await screen.findByText(/match your draft/)).toBeTruthy()
      if (mode === 'removed')
        expect(await screen.findByText('Threshold removed')).toBeTruthy()
      if (mode === 'invalid')
        expect(await screen.findByText(/confirm the save/)).toBeTruthy()
      expect(screen.queryByText(/Legendary Strong saved/)).toBeNull()
      expect(screen.getByLabelText('Notes')).toHaveValue('My edit')
      expect(writes).toHaveLength(1)
    }
  )
})
