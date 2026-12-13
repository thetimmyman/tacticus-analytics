import { describe, it, expect } from 'vitest'
import {
  battleSearchPattern,
  playerOrBossPattern,
  formatBattleLogTime
} from '@/app/lib/utils/battle-log-helpers'
describe('battle history lookup', () => {
  it('keeps literal punctuation in one name, including quotes and LIKE wildcards', () => {
    const entered = 'Example, "Blue" (2)_90%'
    const pattern = '%Example, "Blue" (2)\\_90\\%%'
    expect(battleSearchPattern(entered)).toBe(pattern)
    const quoted = JSON.stringify(pattern)
    expect(playerOrBossPattern(entered)).toBe(
      'displayName.ilike.' + quoted + ',Name.ilike.' + quoted
    )
    expect(battleSearchPattern('Example\\Unit')).toBe('%Example\\\\Unit%')
  })
  it('does not guess a time before hydration or for invalid input', () => {
    expect(formatBattleLogTime('2030-01-01T12:00:00Z', false)).toBe('-')
    expect(formatBattleLogTime(null, true)).toBe('-')
    expect(formatBattleLogTime('unavailable', true)).toBe('—')
    expect(formatBattleLogTime('2030-01-01T12:00:00Z', true)).toMatch(/Jan|Dec/)
  })
})
