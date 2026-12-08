import { describe, expect, it } from 'vitest'
import {
  STORAGE_VERSION,
  getBrowserStorage,
  goalsStorageKey,
  loadGoals,
  saveGoals,
  type GoalStorage
} from '@/app/lib/goals/storage'
import type { Goal } from '@/app/lib/goals/model'

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  const storage: GoalStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key)
  }
  return { storage, data }
}

const sample: Goal = {
  id: 'g1',
  title: 'Sample',
  target: 10,
  unit: 'levels',
  current: 2,
  dueDate: '2026-04-01',
  note: '',
  done: false,
  createdAt: '2026-03-01T00:00:00.000Z',
  completedAt: null
}

describe('goalsStorageKey', () => {
  it('is versioned and namespaced per user', () => {
    expect(goalsStorageKey('user-1')).toBe('tacticus-analytics:goals:v1:user-1')
    expect(goalsStorageKey('user-1')).not.toBe(goalsStorageKey('user-2'))
  })

  it('encodes ids so they cannot collide with the suffix', () => {
    expect(goalsStorageKey('a:unreadable')).not.toContain('a:unreadable')
  })
})

describe('save and load', () => {
  it('round-trips goals', () => {
    const { storage } = memory()
    expect(saveGoals(storage, 'u1', [sample])).toEqual({ ok: true })
    expect(loadGoals(storage, 'u1')).toEqual({
      goals: [sample],
      status: 'ok',
      dropped: 0
    })
  })

  it('keeps two accounts apart', () => {
    const { storage } = memory()
    saveGoals(storage, 'u1', [sample])
    expect(loadGoals(storage, 'u2').status).toBe('empty')
    expect(loadGoals(storage, 'u2').goals).toEqual([])
  })

  it('reports empty when nothing is saved', () => {
    expect(loadGoals(memory().storage, 'u1')).toEqual({
      goals: [],
      status: 'empty',
      dropped: 0
    })
  })

  it('writes a versioned envelope', () => {
    const { storage, data } = memory()
    saveGoals(storage, 'u1', [sample])
    expect(JSON.parse(data.get(goalsStorageKey('u1'))!)).toEqual({
      version: STORAGE_VERSION,
      goals: [sample]
    })
  })
})

describe('tolerance', () => {
  it('sets aside unparseable data and does not throw', () => {
    const key = goalsStorageKey('u1')
    const { storage, data } = memory({ [key]: '{not json' })
    expect(loadGoals(storage, 'u1')).toEqual({
      goals: [],
      status: 'corrupt',
      dropped: 0
    })
    expect(data.get(`${key}:unreadable`)).toBe('{not json')
  })

  it.each([
    ['wrong version', JSON.stringify({ version: 99, goals: [] })],
    ['no goals list', JSON.stringify({ version: 1 })],
    ['a bare array', JSON.stringify([sample])],
    ['null', 'null']
  ])('treats %s as corrupt', (_name, raw) => {
    const { storage } = memory({ [goalsStorageKey('u1')]: raw })
    expect(loadGoals(storage, 'u1').status).toBe('corrupt')
  })

  it('keeps valid goals and counts the dropped ones', () => {
    const raw = JSON.stringify({
      version: 1,
      goals: [
        sample,
        { ...sample, id: 'bad', title: '' },
        'nonsense',
        { ...sample }
      ]
    })
    const { storage } = memory({ [goalsStorageKey('u1')]: raw })
    const result = loadGoals(storage, 'u1')
    expect(result.status).toBe('partial')
    expect(result.dropped).toBe(3)
    expect(result.goals).toEqual([sample])
  })

  it('reports unavailable for null storage or a throwing getItem', () => {
    expect(loadGoals(null, 'u1').status).toBe('unavailable')
    const throwing: GoalStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {},
      removeItem: () => {}
    }
    expect(loadGoals(throwing, 'u1').status).toBe('unavailable')
    expect(loadGoals(memory().storage, '').status).toBe('unavailable')
  })

  it('maps a full disk to "full" and other failures to "unavailable"', () => {
    const quota: GoalStorage = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    }
    expect(saveGoals(quota, 'u1', [sample])).toEqual({
      ok: false,
      reason: 'full'
    })
    const blocked: GoalStorage = {
      ...quota,
      setItem: () => {
        throw new Error('denied')
      }
    }
    expect(saveGoals(blocked, 'u1', [sample])).toEqual({
      ok: false,
      reason: 'unavailable'
    })
    expect(saveGoals(null, 'u1', [sample])).toEqual({
      ok: false,
      reason: 'unavailable'
    })
  })
})

describe('getBrowserStorage', () => {
  it('returns the window storage when it works', () => {
    expect(getBrowserStorage()).not.toBeNull()
  })

  it('returns null when access throws', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked')
      }
    })
    try {
      expect(getBrowserStorage()).toBeNull()
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original)
    }
  })
})
