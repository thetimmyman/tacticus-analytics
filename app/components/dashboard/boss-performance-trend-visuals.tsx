'use client'

import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { type TrendDirection } from './boss-performance-tooltips'

export const getTrendIcon = (trend: TrendDirection, lower = false) => {
  const up = (trend === 'improving') !== lower
  const Icon = trend === 'stable' ? Minus : up ? TrendingUp : TrendingDown
  if (trend === 'unavailable') return <span className="size-4" aria-hidden />
  return (
    <span className="inline-flex text-secondary-wh40k">
      <span className="sr-only">
        {trend === 'stable' ? 'Steady' : up ? 'Increased' : 'Decreased'}
      </span>
      <Icon aria-hidden className="size-4" />
    </span>
  )
}

export const getProblemSeverityColor = (
  severity: 'low' | 'medium' | 'high'
) => {
  switch (severity) {
    case 'high':
      return 'border-l-red-500 bg-red-500/10'
    case 'medium':
      return 'border-l-yellow-500 bg-yellow-500/10'
    case 'low':
      return 'border-l-green-500 bg-green-500/10'
  }
}
