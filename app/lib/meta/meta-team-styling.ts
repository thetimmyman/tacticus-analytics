import type { MetaBadgeLabel } from './meta-team-names'

type StylingMap = Record<MetaBadgeLabel, string>

// The foreground comes from the active theme. A soft tint and border keep
// team colors distinct without assuming every card has a dark background.
const META_TEAM_COLORS: StylingMap = {
  Admech: 'bg-red-500/10 border-red-500/50',
  Battlesuits: 'bg-red-400/10 border-red-400/60',
  Custodes: 'bg-amber-500/10 border-amber-500/50',
  'Double Howl': 'bg-slate-500/10 border-slate-500/50',
  Forcasmo: 'bg-emerald-500/10 border-emerald-500/50',
  Lavstodes: 'bg-pink-500/10 border-pink-500/50',
  "Neuro / Z'Kar": 'bg-purple-500/10 border-purple-500/50',
  Orkz: 'bg-green-500/10 border-green-500/50',
  Abaddon: 'bg-orange-500/10 border-orange-500/50',
  Helbrecht: 'bg-white/10 border-(--card-border)',
  Atlacoya: 'bg-blue-500/10 border-blue-500/50',
  Other: 'bg-(--bg-secondary) border-(--card-border)'
}

function resolveColor(teamName: string, isSelected: boolean): string {
  if (isSelected) return 'bg-(--accent) text-on-accent-wh40k border-(--accent)'
  const color = Object.hasOwn(META_TEAM_COLORS, teamName)
    ? META_TEAM_COLORS[teamName as MetaBadgeLabel]
    : META_TEAM_COLORS.Other
  return `text-primary-wh40k ${color}`
}

export function getMetaTeamBadgeClasses(
  teamName: string,
  isSelected: boolean
): string {
  const interactiveClasses = isSelected
    ? 'ring-2 ring-(--accent) ring-offset-1 ring-offset-(--card-bg)'
    : 'hover:underline hover:underline-offset-2'
  return `${resolveColor(teamName, isSelected)} ${interactiveClasses}`
}

export function getMetaTeamColorClasses(
  teamName: string,
  isSelected: boolean
): string {
  return resolveColor(teamName, isSelected)
}
