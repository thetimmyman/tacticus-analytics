import {
  Castle,
  Hexagon,
  Landmark,
  Moon,
  Orbit,
  Shield,
  Skull,
  Sparkles,
  Sun
} from 'lucide-react'
import type { ThemeEntry } from './catalogue'
import type { GuildTheme } from '@/app/lib/theme-system'

function symbol(item: ThemeEntry) {
  if (item.code === 'guild') return Castle
  if (item.code === 'dark') return Moon
  if (item.code === 'light') return Sun
  switch (item.group) {
    case 'Chaos':
      return Skull
    case 'Imperium':
      return Landmark
    case 'Astartes':
      return Shield
    case 'Xenos':
      return Orbit
    case 'Special':
      return Sparkles
    default:
      return Hexagon
  }
}

// A decorative miniature of the analytics UI. Its label sits outside the
// miniature, in the reader's current palette, even for an unfamiliar theme.
export function ThemeSample({
  item,
  palette = item.palette
}: {
  item: ThemeEntry
  palette?: GuildTheme
}) {
  const Glyph = symbol(item)
  const {
    primary,
    secondary,
    background,
    cardBg,
    cardBorder,
    semanticOverrides: colors
  } = palette
  const text = colors?.textPrimary ?? palette.text.primary
  const muted = colors?.textSecondary ?? palette.text.secondary
  const accent = colors?.accent ?? palette.accent
  return (
    <span
      aria-hidden
      className="block overflow-hidden rounded-md"
      style={{
        background:
          'linear-gradient(120deg,' +
          background.from +
          ',' +
          background.via +
          ',' +
          background.to +
          ')'
      }}
    >
      <svg viewBox="0 0 200 83" className="block h-auto w-full" fill="none">
        <path
          d="M3 80 46 0m-29 83L60 0m-29 83L74 0M134 83l43-83m-29 83 43-83m-29 83 43-83"
          stroke={primary}
          strokeWidth="6"
          opacity=".09"
        />
        <rect
          x="9"
          y="8"
          width="182"
          height="67"
          rx="6"
          fill={cardBg}
          stroke={cardBorder}
        />
        <rect
          x="10"
          y="9"
          width="36"
          height="65"
          rx="5"
          fill={primary}
          opacity=".1"
        />
        <Glyph
          x="18"
          y="16"
          width="20"
          height="20"
          color={accent}
          strokeWidth={1.8}
        />
        <path
          d="M20 46h16M20 54h12M20 62h15"
          stroke={muted}
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity=".65"
        />
        <path
          d="M59 19h38"
          stroke={text}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M59 26h25"
          stroke={muted}
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity=".68"
        />
        <path
          d="M58 39h87m-87 13h87m-87 13h87"
          stroke={muted}
          strokeWidth=".65"
          opacity=".25"
        />
        <path
          d="M58 61l15-9 12 2 12-12 15 5 14-11 16-6v35H58Z"
          fill={accent}
          opacity=".15"
        />
        <path
          d="M58 61l15-9 12 2 12-12 15 5 14-11 16-6"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx="142" cy="30" r="3" fill={accent} />
        <rect x="155" y="16" width="26" height="7" fill={primary} rx="3.5" />
        <circle cx="168" cy="49" r="12" stroke={secondary} strokeWidth="5" />
        <circle
          cx="168"
          cy="49"
          r="12"
          stroke={accent}
          strokeWidth="5"
          strokeDasharray="46 76"
          transform="rotate(-90 168 49)"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}
