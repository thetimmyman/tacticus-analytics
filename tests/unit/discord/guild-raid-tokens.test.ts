import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerWasmSolver } from '@tacticus/solver-core/wasmLoader'
import { computeTokensFromGuildRaid } from '@/app/api/discord/interactions/command-handlers/handlers/tokens/guild-raid-tokens'
import { calculateTokenAvailability } from '@/app/lib/calculations/token-calculation'
import type { GuildRaidEntry } from '@/app/lib/api/tacticus-client'

const NOW = new Date('2026-05-03T18:00:00.000Z')

const epochMs = (iso: string) => new Date(iso).getTime()

function entry(
  partial: Partial<GuildRaidEntry> & { userId: string; startedOn: number }
): GuildRaidEntry {
  return {
    username: 'Player',
    damageType: 'Battle',
    completedOn: partial.startedOn + 60_000,
    unitId: 'u',
    damageDealt: 100,
    encounterType: 'Boss',
    tier: 1,
    set: 0,
    ...partial
  }
}

describe('computeTokensFromGuildRaid', () => {
  it('normalizes millisecond timestamps for Discord token and bomb availability', () => {
    const status = computeTokensFromGuildRaid(
      [
        entry({
          userId: 'A',
          username: 'Player A',
          damageType: 'Battle',
          startedOn: epochMs('2026-05-03T17:00:00.000Z')
        }),
        entry({
          userId: 'A',
          username: 'Player A',
          damageType: 'Bomb',
          startedOn: epochMs('2026-05-03T17:30:00.000Z')
        })
      ],
      [],
      ['A'],
      NOW
    )

    expect(status).toHaveLength(1)
    expect(status[0]).toMatchObject({
      userId: 'A',
      tokensAvailable: 1,
      tokensUsed: 1,
      bombsAvailable: 0,
      tokenNextSeconds: 11 * 60 * 60
    })
    expect(status[0]?.bombCooldown).toBe('17h 30m')
  })

  it('matches the canonical token engine for a player who battles while at 0 tokens (parity)', () => {
    // The Discord fast path must agree with calculateTokenAvailability (the web path).
    const t1 = epochMs('2026-05-03T17:00:00.000Z')
    const t2 = epochMs('2026-05-03T17:10:00.000Z')
    const t3 = epochMs('2026-05-03T17:20:00.000Z')

    const status = computeTokensFromGuildRaid(
      [
        entry({ userId: 'Z', username: 'Zed', startedOn: t1 }),
        entry({ userId: 'Z', username: 'Zed', startedOn: t2 }),
        entry({ userId: 'Z', username: 'Zed', startedOn: t3 })
      ],
      [],
      ['Z'],
      NOW
    )

    const canonical = calculateTokenAvailability(
      [t1, t2, t3].map((ms) => ({
        displayName: 'Zed',
        damageType: 'Battle' as const,
        startedOn: new Date(ms).toISOString()
      })),
      undefined,
      NOW
    )

    expect(status).toHaveLength(1)
    expect(status[0]?.tokensAvailable).toBe(canonical.tokensAvailable)
    expect(status[0]?.tokenNextSeconds).toBe(canonical.tokenNextSeconds)
    expect(status[0]?.tokensAvailable).toBe(0)
    // Spends never re-anchor the regen timer.
    expect(status[0]?.tokenNextSeconds).toBe(11 * 60 * 60) // 11h
    expect(status[0]?.tokensUsed).toBe(3)
  })

  it('anchors the replay at the season start when provided', () => {
    const anchorStart = new Date(NOW.getTime() - 30 * 60 * 60 * 1000)
    const status = computeTokensFromGuildRaid(
      [
        entry({
          userId: 'A',
          username: 'Player A',
          startedOn: NOW.getTime() - 4 * 60 * 60 * 1000
        })
      ],
      [],
      ['A'],
      NOW,
      anchorStart
    )

    expect(status).toHaveLength(1)
    expect(status[0]).toMatchObject({
      tokensAvailable: 2,
      tokensUsed: 1,
      tokenNextSeconds: 8 * 60 * 60
    })
  })

  it('gives roster members with no entries the anchored no-battle baseline', () => {
    const anchorStart = new Date(NOW.getTime() - 26 * 60 * 60 * 1000)
    const status = computeTokensFromGuildRaid(
      [],
      [],
      ['IDLE'],
      NOW,
      anchorStart
    )

    expect(status).toHaveLength(1)
    expect(status[0]).toMatchObject({
      userId: 'IDLE',
      tokensAvailable: 3,
      bombsAvailable: 1,
      tokenCooldown: null
    })
  })
})

describe('guild replay batch', () => {
  afterEach(() => {
    registerWasmSolver(null)
    vi.restoreAllMocks()
  })

  const anchor = new Date(NOW.getTime() - 3600_000 + 500)
  const start = Math.floor(anchor.getTime() / 1000)
  const hit = (userId: string, offset: number, bomb = false) =>
    entry({
      userId,
      startedOn: start + offset,
      damageType: bomb ? 'Bomb' : 'Battle'
    })
  const run = () =>
    computeTokensFromGuildRaid(
      [
        hit('a', 50),
        hit('b', 20),
        hit('a', 0),
        hit('c', 90, true),
        hit('c', 30, true)
      ],
      [hit('a', 0), hit('gone', 5), hit('c', 60, true)],
      ['a', 'b', 'c', 'empty'],
      new Date(NOW.getTime() + 999),
      anchor
    )

  it('batches only battle histories once and retains anchored empty cooldowns', () => {
    const expected = run()
    expect(
      expected.map((s) => [
        s.userId,
        s.tokensUsed,
        s.tokenCooldown,
        s.tokenNextSeconds
      ])
    ).toEqual([
      ['a', 2, '11h', 39600],
      ['b', 1, '11h', 39600],
      ['c', 0, '11h', null],
      ['empty', 0, '11h', null]
    ])
    expect(expected[2]?.bombCooldown).toBe('17h 1m')
    const replay = vi.fn(() => Float64Array.of(0, 39600, 1, 39600))
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      replay_tokens: replay
    })
    const iso = vi.spyOn(Date.prototype, 'toISOString')
    expect(run()).toEqual(expected)
    expect(replay).toHaveBeenCalledTimes(1)
    expect(replay).toHaveBeenCalledWith(
      Uint32Array.of(0, 3, 4),
      Float64Array.of(start + 50, start, start, start + 20),
      start,
      start + 3600
    )
    expect(iso).not.toHaveBeenCalled()
  })

  it('rejects the whole batch on a bad tail, short reply or trap', () => {
    const expected = run()
    for (const replay of [
      () => Float64Array.of(3, 0, 1, 43200),
      () => Float64Array.of(3, 0),
      () => {
        throw new WebAssembly.RuntimeError()
      }
    ]) {
      registerWasmSolver({
        solve_raid_assignments_json: () => '',
        replay_tokens: replay
      })
      expect(run()).toEqual(expected)
    }
  })

  it('replays a full roster at the exact first-battle tick without JS sorting or ISO conversion', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `member-${i}`)
    const entries = ids.flatMap((id) =>
      Array.from({ length: 60 }, (_, i) => hit(id, 59 - i, i % 3 === 0))
    )
    const read = () =>
      computeTokensFromGuildRaid(
        entries,
        [],
        ids,
        new Date((start + 43200) * 1000 + 999)
      )
    const expected = read()
    expect(expected[0]).toMatchObject({
      tokensAvailable: 1,
      tokenNextSeconds: null,
      tokenCooldown: null,
      tokensUsed: 40
    })
    const replay = vi.fn((_offsets: Uint32Array, _times: Float64Array) => {
      return Float64Array.from(ids.flatMap(() => [1, 0]))
    })
    registerWasmSolver({
      solve_raid_assignments_json: () => '',
      replay_tokens: replay
    })
    const iso = vi.spyOn(Date.prototype, 'toISOString')
    const sort = vi.spyOn(Array.prototype, 'sort')
    const actual = read()
    const sorts = sort.mock.calls.length
    sort.mockRestore()
    expect(sorts).toBe(0)
    expect(iso).not.toHaveBeenCalled()
    expect(actual).toEqual(expected)
    expect(replay).toHaveBeenCalledTimes(1)
    expect(replay.mock.calls[0]?.[1]).toHaveLength(1200)
  })
})
