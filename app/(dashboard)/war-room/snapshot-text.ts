import {
  formatCount,
  type MetaInsightsSnapshot,
  type Rate
} from '@/app/lib/war/meta-insights/meta-insights'
import { LOW_SAMPLE_BATTLES } from '@/app/lib/war/meta-insights/matchup-grid'

export const REPORT_FLOOR = 60
export const LEVEL_FLOOR = 100
export const percent = (value: number) => Math.round(value * 100) + '%'
export function recorded(period: MetaInsightsSnapshot) {
  const seasons = Array.from(new Set(period.seasons)).sort((a, b) => a - b)
  const span = !seasons.length
    ? ''
    : seasons.length === 1
      ? 'Season ' + seasons[0]
      : 'Seasons ' +
        (seasons.every((value, i) => !i || value === seasons[i - 1]! + 1)
          ? seasons[0] + '–' + seasons[seasons.length - 1]
          : seasons.join(', '))
  const updated = period.generatedAt.slice(0, 10)
  return [
    span,
    formatCount(period.battles) +
      (period.battles === 1 ? ' battle' : ' battles'),
    updated ? 'Updated ' + updated : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

export function sampleText(rate: Rate, smallLabel = 'Small sample') {
  return (
    formatCount(rate.battles) +
    ' battles' +
    (rate.battles < LOW_SAMPLE_BATTLES ? ' · ' + smallLabel : '')
  )
}
