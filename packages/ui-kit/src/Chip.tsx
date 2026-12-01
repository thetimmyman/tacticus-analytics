import type { ReactNode } from 'react'
import { Check, OctagonX, TriangleAlert } from 'lucide-react'
import { Badge, type BadgeVariant } from './badge'
import { cn } from './cn'

export type ChipTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad'

// Chip is a compact Badge. The tone maps to the Badge variant that already binds
// the theme's status tokens, so a theme change cannot change what a tone means.
const toneVariant: Record<ChipTone, BadgeVariant> = {
  neutral: 'secondary',
  accent: 'default',
  good: 'success',
  warn: 'warning',
  bad: 'destructive'
}

// Status tones also carry a shape and a text label (the caller's children), so the
// meaning never rests on hue.
// The Badge tints are translucent, so the label would sit on a mix of tint and
// whatever lies behind the chip. Laying the tint over the theme's solid surface keeps
// the label's backdrop the same on every card, and measured at 4.5:1 or better.
const toneBackdrop: Record<ChipTone, string> = {
  neutral:
    'bg-(--dropdown-bg-solid) bg-[linear-gradient(var(--bg-secondary),var(--bg-secondary))] text-primary-wh40k',
  accent: '',
  good: 'bg-(--dropdown-bg-solid) bg-[linear-gradient(var(--success-bg),var(--success-bg))]',
  warn: 'bg-(--dropdown-bg-solid) bg-[linear-gradient(var(--warning-bg),var(--warning-bg))]',
  bad: 'bg-(--dropdown-bg-solid) bg-[linear-gradient(var(--error-bg),var(--error-bg))]'
}

const toneGlyph = {
  good: Check,
  warn: TriangleAlert,
  bad: OctagonX
} as const

export interface ChipProps {
  tone?: ChipTone
  /** Replaces the tone's glyph. Pass `null` for none. */
  icon?: ReactNode
  className?: string
  children: ReactNode
}

export function Chip({
  tone = 'neutral',
  icon,
  className,
  children
}: ChipProps) {
  const Glyph =
    tone in toneGlyph ? toneGlyph[tone as keyof typeof toneGlyph] : null
  const glyph =
    icon !== undefined ? (
      icon
    ) : Glyph ? (
      <Glyph className="h-3 w-3 shrink-0" aria-hidden="true" />
    ) : null
  return (
    <Badge
      variant={toneVariant[tone]}
      className={cn(
        'gap-1 px-1.5 py-px text-micro font-semibold sm:text-xs',
        tone === 'accent' && 'border-(--accent)',
        toneBackdrop[tone],
        className
      )}
    >
      {glyph}
      {children}
    </Badge>
  )
}
