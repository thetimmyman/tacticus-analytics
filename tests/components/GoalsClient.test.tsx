import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import GoalsClient from '@/app/(dashboard)/goals/GoalsClient'
import { goalsStorageKey } from '@/app/lib/goals/storage'
import { exportGoalsJson } from '@/app/lib/goals/transfer'
import type { Goal } from '@/app/lib/goals/model'
import { workspaces } from '@/app/components/navigation/workspaces'

function goal(id: string, overrides: Partial<Goal> = {}): Goal {
  return {
    id,
    title: `Goal ${id}`,
    target: null,
    unit: '',
    current: null,
    dueDate: null,
    note: '',
    done: false,
    createdAt: '2026-03-01T00:00:00.000Z',
    completedAt: null,
    ...overrides
  }
}

function seed(userId: string, goals: Goal[]) {
  window.localStorage.setItem(
    goalsStorageKey(userId),
    JSON.stringify({ version: 1, goals })
  )
}

function stored(userId: string): Goal[] {
  return JSON.parse(
    window.localStorage.getItem(goalsStorageKey(userId)) ?? '{"goals":[]}'
  ).goals
}

async function renderGoals(userId = 'user-a') {
  render(<GoalsClient userId={userId} />)
  await screen.findByRole('heading', { name: 'Goals' })
}

async function addGoalViaForm(
  user: ReturnType<typeof userEvent.setup>,
  title: string,
  extra: { target?: string; unit?: string } = {}
) {
  await user.click(screen.getAllByRole('button', { name: /^add goal$/i })[0]!)
  const dialog = await screen.findByRole('dialog')
  await user.type(within(dialog).getByLabelText('Title'), title)
  if (extra.target)
    await user.type(within(dialog).getByLabelText('Target'), extra.target)
  if (extra.unit)
    await user.type(within(dialog).getByLabelText('Unit'), extra.unit)
  await user.click(within(dialog).getByRole('button', { name: /^add goal$/i }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

const realStorage = Object.getOwnPropertyDescriptor(window, 'localStorage')

function stubStorage(methods: Pick<Storage, 'getItem' | 'setItem'>) {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: { ...methods, removeItem: () => {} }
  })
}

describe('GoalsClient', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => {
    vi.restoreAllMocks()
    if (realStorage) Object.defineProperty(window, 'localStorage', realStorage)
  })

  it('shows the empty state with starter templates and the storage note', async () => {
    await renderGoals()
    expect(screen.getByText('Saved on this device')).toBeTruthy()
    expect(screen.getByText('Set your first goal')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /Use all tokens daily for a week/ })
    ).toBeTruthy()
  })

  it('starts the form from a template and saves to this browser only', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await renderGoals()
    await user.click(
      screen.getByRole('button', { name: /Use all tokens daily for a week/ })
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      (within(dialog).getByLabelText('Title') as HTMLInputElement).value
    ).toBe('Use all tokens daily for a week')
    await user.click(
      within(dialog).getByRole('button', { name: /^add goal$/i })
    )
    await waitFor(() => expect(stored('user-a')).toHaveLength(1))
    expect(stored('user-a')[0]).toMatchObject({ target: 7, unit: 'days' })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(await screen.findByRole('progressbar')).toBeTruthy()
  })

  it('shows field errors and keeps the form open', async () => {
    const user = userEvent.setup()
    await renderGoals()
    await user.click(screen.getAllByRole('button', { name: /^add goal$/i })[0]!)
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Target'), 'lots')
    await user.click(
      within(dialog).getByRole('button', { name: /^add goal$/i })
    )
    expect(within(dialog).getByText('Give the goal a title.')).toBeTruthy()
    expect(within(dialog).getByText(/Target must be a number/)).toBeTruthy()
    expect(
      within(dialog).getByLabelText('Title').getAttribute('aria-invalid')
    ).toBe('true')
    expect(stored('user-a')).toHaveLength(0)
  })

  it('edits a goal', async () => {
    const user = userEvent.setup()
    seed('user-a', [goal('a', { title: 'Old title' })])
    await renderGoals()
    await user.click(screen.getByRole('button', { name: 'Edit: Old title' }))
    const dialog = await screen.findByRole('dialog')
    const title = within(dialog).getByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'New title')
    await user.click(
      within(dialog).getByRole('button', { name: 'Save changes' })
    )
    await waitFor(() => expect(stored('user-a')[0]!.title).toBe('New title'))
  })

  it('marks done into Completed and reopens', async () => {
    const user = userEvent.setup()
    seed('user-a', [goal('a'), goal('b')])
    await renderGoals()
    await user.click(screen.getByRole('button', { name: 'Mark done: Goal a' }))
    const completed = screen.getByRole('region', { name: 'Completed' })
    expect(within(completed).getByText('Goal a')).toBeTruthy()
    expect(stored('user-a')[0]).toMatchObject({ done: true })
    await user.click(
      screen.getByRole('button', { name: 'Reopen goal: Goal a' })
    )
    expect(screen.queryByRole('region', { name: 'Completed' })).toBeNull()
    expect(stored('user-a')[0]).toMatchObject({
      done: false,
      completedAt: null
    })
  })

  it('reorders with the arrow buttons and keeps focus on the moved row', async () => {
    const user = userEvent.setup()
    seed('user-a', [goal('a'), goal('b'), goal('c')])
    await renderGoals()
    expect(
      (
        screen.getByRole('button', {
          name: 'Move up: Goal a'
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Move up: Goal c' }))
    expect(stored('user-a').map((g) => g.id)).toEqual(['a', 'c', 'b'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Move up: Goal c'
    )
    await user.click(screen.getByRole('button', { name: 'Move up: Goal c' }))
    expect(stored('user-a').map((g) => g.id)).toEqual(['c', 'a', 'b'])
    // At the top, focus moves to the arrow that still works.
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Move down: Goal c'
    )
  })

  it('confirms before deleting and can be cancelled', async () => {
    const user = userEvent.setup()
    seed('user-a', [goal('a')])
    await renderGoals()
    await user.click(screen.getByRole('button', { name: 'Delete: Goal a' }))
    let dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(stored('user-a')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Delete: Goal a' }))
    dialog = await screen.findByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete goal' })
    )
    expect(stored('user-a')).toHaveLength(0)
    expect(screen.getByText('Set your first goal')).toBeTruthy()
  })

  it('keeps accounts apart', async () => {
    seed('user-a', [goal('a', { title: 'Mine' })])
    seed('user-b', [goal('b', { title: 'Theirs' })])
    await renderGoals('user-b')
    expect(screen.getByText('Theirs')).toBeTruthy()
    expect(screen.queryByText('Mine')).toBeNull()
  })

  it('names due status in text, not colour alone', async () => {
    const now = new Date()
    const key = (offset: number) => {
      const d = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset
      )
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    seed('user-a', [
      goal('a', { dueDate: key(-2) }),
      goal('b', { dueDate: key(3) })
    ])
    await renderGoals()
    expect(screen.getByText(/Overdue by 2 days/)).toBeTruthy()
    expect(screen.getByText(/Due in 3 days/)).toBeTruthy()
    expect(screen.getByText(/1 overdue/)).toBeTruthy()
  })

  it('warns when saved data is corrupt and keeps working', async () => {
    window.localStorage.setItem(goalsStorageKey('user-a'), '{broken')
    await renderGoals()
    expect(screen.getByText('Saved goals could not be read')).toBeTruthy()
    expect(screen.getByText('Set your first goal')).toBeTruthy()
  })

  it('warns when the browser blocks storage and does not crash on add', async () => {
    const user = userEvent.setup()
    stubStorage({
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      }
    })
    await renderGoals()
    expect(screen.getByText('This browser is blocking storage')).toBeTruthy()
    await addGoalViaForm(user, 'Still here')
    expect(screen.getByText('Still here')).toBeTruthy()
  })

  it('explains a full browser store', async () => {
    const user = userEvent.setup()
    await renderGoals()
    stubStorage({
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    })
    await addGoalViaForm(user, 'Won’t fit')
    expect(screen.getByText('Your browser storage is full')).toBeTruthy()
  })

  it('stops at 50 goals with a message', async () => {
    seed(
      'user-a',
      Array.from({ length: 50 }, (_, i) => goal(`g${i}`))
    )
    await renderGoals()
    expect(screen.getByText(/the maximum/)).toBeTruthy()
    for (const button of screen.getAllByRole('button', {
      name: /^add goal$/i
    })) {
      expect((button as HTMLButtonElement).disabled).toBe(true)
    }
  })

  describe('import and export', () => {
    function pick(file: File) {
      const input = screen.getByLabelText('Choose a goals file to import')
      return userEvent.setup().upload(input as HTMLInputElement, file)
    }

    it('imports a valid file, skipping goals already present', async () => {
      seed('user-a', [goal('a')])
      await renderGoals()
      const text = exportGoalsJson([goal('a'), goal('b')], new Date())
      await pick(new File([text], 'goals.json', { type: 'application/json' }))
      await waitFor(() =>
        expect(stored('user-a').map((g) => g.id)).toEqual(['a', 'b'])
      )
    })

    it('rejects an unknown shape with a clear message and changes nothing', async () => {
      seed('user-a', [goal('a')])
      await renderGoals()
      await pick(
        new File(['{"hello":1}'], 'x.json', { type: 'application/json' })
      )
      const alert = await screen
        .findByRole('alert', { name: '' })
        .catch(() => null)
      expect(alert).not.toBeNull()
      expect(await screen.findByText(/not a goals export file/)).toBeTruthy()
      expect(stored('user-a')).toHaveLength(1)
    })

    it('exports the list as a JSON download', async () => {
      const user = userEvent.setup()
      seed('user-a', [goal('a')])
      const createUrl = vi.fn(() => 'blob:goals')
      Object.assign(URL, {
        createObjectURL: createUrl,
        revokeObjectURL: vi.fn()
      })
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {})
      await renderGoals()
      await user.click(screen.getByRole('button', { name: /^export$/i }))
      await act(async () => {})
      expect(createUrl).toHaveBeenCalledTimes(1)
      expect(click).toHaveBeenCalledTimes(1)
    })
  })
})

describe('Goals navigation', () => {
  it('is a Command section that the workspace matches', () => {
    const command = workspaces.find((workspace) => workspace.id === 'command')!
    expect(command.sections.map((section) => section.href)).toContain('/goals')
    expect(command.match).toContain('/goals')
  })
})
