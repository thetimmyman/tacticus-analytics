import { describe, expect, it } from 'vitest'
import { TEST_SNAPSHOT } from '@/app/lib/war/meta-insights/meta-insights.fixture'
import { recorded, sampleText } from './snapshot-text'

describe('Matchup report labels', () => {
  it('describes just the seasons that contributed', () => {
    expect(recorded(TEST_SNAPSHOT)).toBe(
      'Season 26 · 1,000 battles · Updated 2026-11-30'
    )
    expect(recorded({ ...TEST_SNAPSHOT, seasons: [24, 26, 23] })).toContain(
      'Seasons 23, 24, 26'
    )
    expect(recorded({ ...TEST_SNAPSHOT, seasons: [25, 26, 24] })).toContain(
      'Seasons 24–26'
    )
    expect(recorded({ ...TEST_SNAPSHOT, seasons: [], battles: 0 })).toBe(
      '0 battles · Updated 2026-11-30'
    )
  })
  it('flags measured small samples but reports zero clears', () => {
    expect(sampleText({ rate: 0, battles: 99 })).toBe(
      '99 battles · Small sample'
    )
    expect(sampleText({ rate: 0, battles: 100 })).toBe('100 battles')
  })
})
