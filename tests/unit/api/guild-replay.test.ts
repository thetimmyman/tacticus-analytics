import { expect, it, vi } from 'vitest'
import { registerWasmSolver } from '../../../packages/solver-core/src/wasmLoader'
import { guildReplay } from '../../../app/lib/token-service/guild-replay'

it('packs a guild once, keeps millisecond source indices and refuses incomplete results', () => {
  const hit = {
    userId: 'alpha',
    displayName: null,
    damageType: 'Battle',
    startedOn: '2020-01-01T00:00:00.123Z',
    damageDealt: 1
  } as const
  const rows = Array(256).fill(hit)
  const members = ['alpha', 'beta']
  const run = vi.fn(() =>
    Float64Array.of(256, 256, 256, 0, 0, 0, 0, 0, 3, 0, 0)
  )
  registerWasmSolver({
    solve_raid_assignments_json: () => '',
    guild_replay: run
  })
  try {
    const read = () => guildReplay(members, rows, [], undefined, 1577836800)
    expect(guildReplay(members, [hit], [], undefined, 0)).toBeNull()
    expect(run).not.toHaveBeenCalled()
    expect(read()?.players.get('alpha')).toEqual({
      used: 256,
      last: hit.startedOn,
      tokensAvailable: 0,
      tokenNextSeconds: null,
      bombsAvailable: 1,
      bombNextSeconds: null
    })
    expect(run).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledWith(
      Float64Array.from(rows.flatMap(() => [0, 1577836800123, 3])),
      2,
      undefined,
      1577836800
    )
    run.mockReturnValue(Float64Array.of(1))
    expect(read()).toBeNull()
    rows[0] = { ...hit, startedOn: 'bad' }
    expect(read()).toBeNull()
    expect(run).toHaveBeenCalledTimes(2)
  } finally {
    registerWasmSolver(null)
  }
})
