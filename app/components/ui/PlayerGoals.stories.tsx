import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import GoalsClient from '@/app/(dashboard)/goals/GoalsClient'
import { goalsStorageKey } from '@/app/lib/goals/storage'
import { localDateKey, type Goal } from '@/app/lib/goals/model'
import { MobileTabBar } from '../navigation/MobileTabBar'
import { workspaces } from '../navigation/workspaces'

/**
 * Visual qualification fixtures for personal goals. Goals live in browser
 * storage, so each story writes its own invented data under a fixture account
 * before the page reads it. The wrapper mimics the dashboard shell: the same
 * page padding, the bottom reserve and the real phone tab bar.
 */

const meta: Meta = {
  title: 'Goals/Player goals',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const USER = 'story-user'

function offsetKey(days: number): string {
  const now = new Date()
  return localDateKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  )
}

function goal(id: string, overrides: Partial<Goal>): Goal {
  return {
    id,
    title: id,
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

const sampleGoals: Goal[] = [
  goal('unit-level', {
    title: 'Raise Sample Vanguard to level 40',
    target: 40,
    current: 12,
    unit: 'levels',
    dueDate: offsetKey(5),
    note: 'Needs two more upgrade materials per level.'
  }),
  goal('raid-damage', {
    title:
      'Reach a season raid damage total with a deliberately long goal title that wraps',
    target: 2000000,
    current: 1400000,
    unit: 'damage',
    dueDate: offsetKey(-2)
  }),
  goal('tokens', {
    title: 'Use all tokens daily for a week',
    target: 7,
    current: 7,
    unit: 'days',
    dueDate: offsetKey(0)
  }),
  goal('free-text', {
    title: 'Learn the second boss rotation',
    note: 'Watch two replays and write down the opening order.'
  }),
  goal('finished', {
    title: 'Unlock the sample forge',
    done: true,
    completedAt: '2026-03-02T10:00:00.000Z'
  })
]

function seed(raw: string | null) {
  try {
    if (raw === null) window.localStorage.removeItem(goalsStorageKey(USER))
    else window.localStorage.setItem(goalsStorageKey(USER), raw)
  } catch {
    // The fixture still renders without storage.
  }
}

function Shell({ raw }: { raw: string | null }) {
  useState(() => seed(raw))
  return (
    <div className="mobile-page-bottom-reserve min-h-screen bg-linear-to-br from-(--bg-from) via-(--bg-via) to-(--bg-to)">
      <main className="mx-auto w-full max-w-[1680px] px-4 py-8 lg:px-6 xl:px-8">
        <GoalsClient userId={USER} />
      </main>
      <MobileTabBar workspaces={workspaces} currentSeason="112" />
    </div>
  )
}

export const Populated: Story = {
  render: () => (
    <Shell raw={JSON.stringify({ version: 1, goals: sampleGoals })} />
  )
}

export const Empty: Story = {
  render: () => <Shell raw={null} />
}

export const UnreadableData: Story = {
  render: () => <Shell raw="{not json" />
}

export const AtLimit: Story = {
  render: () => (
    <Shell
      raw={JSON.stringify({
        version: 1,
        goals: Array.from({ length: 50 }, (_, i) =>
          goal(`g${i}`, { title: `Sample goal ${i + 1}` })
        )
      })}
    />
  )
}
