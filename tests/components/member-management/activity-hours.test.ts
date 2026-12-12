import { describe, it, expect } from 'vitest'
import {
  buildHours,
  hourLabel,
  offsetMinutes,
  zoneLabel,
  defaultRarities,
  activityOptions
} from '@/app/(dashboard)/guild-management/members/components/activity-hours'
const rows = [
  { hour_of_day: 22, battle_count: 3 },
  { hour_of_day: 2, battle_count: 1 }
]
describe('Member activity by hour', () => {
  it('fills missing hours, rotates into local order, and keeps shares based on the full count', () => {
    const chart = buildHours(rows, 330)
    expect(chart.hours).toHaveLength(24)
    expect(chart.total).toBe(4)
    expect(chart.hours[0]).toMatchObject({ start: 30, count: 0 })
    expect(chart.hours[3]).toMatchObject({ start: 210, count: 3, percent: 75 })
    expect(chart.hours[7]?.count).toBe(1)
    expect(chart.peak).toBe(3)
    expect(chart.peakCount).toBe(1)
    expect(hourLabel(chart.hours[23]!.start)).toBe('23:30–00:30')
  })
  it('supports negative non-hour offsets, ties, and daylight saving offsets at the viewing date', () => {
    const chart = buildHours(
      [
        { hour_of_day: 4, battle_count: 4 },
        { hour_of_day: 6, battle_count: 4 }
      ],
      -210
    )
    expect(chart.hours[0]).toMatchObject({ start: 30, count: 4 })
    expect(chart.peakCount).toBe(2)
    expect(
      offsetMinutes('America/New_York', new Date('2026-07-12T03:00:00Z'))
    ).toBe(-240)
    expect(
      offsetMinutes('America/New_York', new Date('2026-12-12T03:00:00Z'))
    ).toBe(-300)
    expect(zoneLabel(-210)).toBe('UTC−03:30')
    expect(zoneLabel(offsetMinutes('Asia/Kathmandu'))).toBe('UTC+05:45')
    expect(zoneLabel(offsetMinutes('Invalid/Zone'))).toBe('UTC')
  })
  it('has no peak without battles and rejects malformed rows instead of showing empty results', () => {
    const chart = buildHours([], 0)
    expect(chart.peakCount).toBe(0)
    expect(chart.hours.every((r) => r.percent === 0)).toBe(true)
    expect(() =>
      buildHours([{ hour_of_day: 24, battle_count: 2 }], 0)
    ).toThrow()
    expect(() =>
      buildHours([{ hour_of_day: 14, battle_count: NaN }], 0)
    ).toThrow()
  })
  it('preserves the two most fought rarities even when displayed in difficulty order', () => {
    const names = ['Rare', 'Epic', 'Mythic', 'Legendary']
    expect(defaultRarities(names)).toEqual(['Rare', 'Epic'])
    expect(activityOptions(names)).toEqual([
      'Mythic',
      'Legendary',
      'Epic',
      'Rare'
    ])
    expect(names[0]).toBe('Rare')
  })
})
