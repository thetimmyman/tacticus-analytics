'use client'

import Image from 'next/image'
import {
  getRankIconUrl,
  getRankName,
  getRankColor
} from '../utils/roster-helpers'

interface RankIconProps {
  rank: number
  size?: 'sm' | 'md' | 'lg'
  showLabel?: boolean
  decorative?: boolean
  className?: string
}

const sizeMap = {
  sm: { icon: 32, text: 'text-xs' },
  md: { icon: 48, text: 'text-sm' },
  lg: { icon: 64, text: 'text-base' }
}

function rankSurfaceColor(rank: number): string {
  const color = getRankColor(rank)
  if (color === 'text-gray-300') return 'text-primary-wh40k'
  if (color === 'text-gray-400' || color === 'text-stone-500')
    return 'text-secondary-wh40k'
  return color
}

export function RankIcon({
  rank,
  size = 'md',
  showLabel = false,
  decorative = showLabel,
  className = ''
}: RankIconProps) {
  const iconUrl = getRankIconUrl(rank)
  const rankName = getRankName(rank)
  const { icon: iconSize, text: textSize } = sizeMap[size]
  const colorClass = rankSurfaceColor(rank)

  if (!iconUrl) {
    // Text fallback for ranks without icons (Adamantium, Mythic, Silver III).
    return (
      <span className={`${colorClass} ${textSize} font-semibold ${className}`}>
        {rankName}
      </span>
    )
  }

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Image
        src={iconUrl}
        alt={decorative ? '' : rankName}
        aria-hidden={decorative || undefined}
        width={iconSize}
        height={iconSize}
        className="object-contain"
        unoptimized // External URL from datamine
      />
      {showLabel && (
        <span className={`${colorClass} ${textSize} font-semibold`}>
          {rankName}
        </span>
      )}
    </span>
  )
}
