import { useId } from 'react'
import {
  type LucideIcon,
  Activity,
  ArrowUpRight,
  Crown,
  Diamond,
  Gauge,
  KeyRound,
  Link2,
  Medal,
  MessageCircle,
  ShieldCheck,
  Star,
  Target,
  Timer,
  Users,
  Zap,
  Award,
  BadgeCheck,
  CalendarDays,
  Flame,
  Shield,
  Swords,
  Trophy
} from 'lucide-react'
import type {
  AchievementCategory,
  AchievementMetric,
  AchievementRarity
} from '@/app/lib/achievements/catalog'

const emblems = {
  participation: CalendarDays,
  votlw_awards: Trophy,
  damage: Swords,
  roster_strength: Shield,
  feats_of_strength: Flame,
  activity: Activity,
  app_basics: BadgeCheck
}

const symbols: Partial<Record<AchievementMetric, LucideIcon>> = {
  bestHit: Target,
  bestBomb: Zap,
  maxSeasonDamage: Gauge,
  playerLevel: Crown,
  rosterUnitCount: Users,
  diamondUnitCount: Diamond,
  legendaryUnitCount: Star,
  maxAbilityLevel: ArrowUpRight,
  hasApiKey: KeyRound,
  hasDiscord: MessageCircle,
  hasShareUrl: Link2,
  hasTimezone: Timer,
  hasBossPrefs: Target,
  hasMetaTeams: Users,
  guildWarCount: ShieldCheck,
  primeKills: Crown,
  perfectHits: Target,
  votlwGoldMedals: Medal,
  votlwSilverMedals: Medal,
  votlwBronzeMedals: Medal
}
const metals = {
  common: ['#f1f5f9', '#b5c3d6', '#526377'],
  uncommon: ['#dbfff0', '#54e0b1', '#135a54'],
  rare: ['#d2f7ff', '#64bcff', '#225693'],
  epic: ['#ffecff', '#c398ff', '#713fa6'],
  legendary: ['#fff9c0', '#ffcb63', '#9c4718'],
  mythic: ['#ffeedb', '#ff797d', '#a7224c']
}

export function AwardMedal({
  category,
  metric,
  rarity,
  muted = false,
  className = 'size-14'
}: {
  category: AchievementCategory
  metric: AchievementMetric
  rarity: AchievementRarity
  muted?: boolean
  className?: string
}) {
  const id = useId()
  const [light, mid, shadow] = metals[rarity] ?? metals.common
  const Symbol = symbols[metric] ?? emblems[category] ?? Award
  const metal = 'url(#' + id + '-metal)'
  const enamel = 'url(#' + id + '-enamel)'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 84 84"
      className={`shrink-0 drop-shadow-sm ${className} ${muted ? 'saturate-50' : ''}`}
    >
      <defs>
        <linearGradient id={id + '-metal'} x2="38%" y2="100%">
          <stop stopColor={light} />
          <stop offset=".3" stopColor={mid} />
          <stop offset=".47" stopColor={light} />
          <stop offset=".53" stopColor={mid} />
          <stop offset=".88" stopColor={shadow} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
        <radialGradient id={id + '-enamel'} cx=".34" cy=".24" r=".9">
          <stop stopColor={shadow} />
          <stop offset="1" stopColor="#101828" />
        </radialGradient>
      </defs>
      <path
        d="M23 5h38l-6 21H29Z"
        fill={enamel}
        stroke={shadow}
        strokeWidth="2"
      />
      <path d="m29 6 5 18h4L34 6Zm26 0-5 18h-4l4-18Z" fill={mid} />
      <path
        d="M42 11 55 20 71 21 69 44 64 61 42 80 20 61 15 44 13 21 29 20Z"
        fill={metal}
        stroke={shadow}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M42 12v34L14 22l15-1ZM42 46l22 15-22 18ZM42 46 71 22l-2 22Z"
        fill={light}
        opacity=".65"
      />
      <path
        d="m42 46 22 15 5-17Zm-22 15 22-15-27-2Zm22-34v34l13-26Z"
        fill={shadow}
        opacity=".65"
      />
      <path
        d="M3 30h16l6 11-17-4zm6 11 14 4 2 7-12-5zm72-11H65l-6 11 17-4zm-6 11-14 4-2 7 12-5z"
        fill={metal}
        stroke={shadow}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle
        cx="42"
        cy="44"
        r="23"
        fill={enamel}
        stroke={metal}
        strokeWidth="3"
      />
      <circle
        cx="42"
        cy="44"
        r="19.5"
        fill="none"
        stroke={mid}
        strokeOpacity=".55"
        strokeWidth="1"
      />
      <path
        d="m42 14 4 4-4 4-4-4zm0 54 3.5 3.5L42 75l-3.5-3.5Z"
        fill={enamel}
      />
      <Symbol
        x={29}
        y={31}
        width="26"
        height="26"
        color={light}
        strokeWidth={2}
      />
    </svg>
  )
}
