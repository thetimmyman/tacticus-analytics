import type { CSSProperties } from 'react'
import { Flag, ChevronRight, Repeat2 } from 'lucide-react'
import type { ProgressionConfig } from '@/app/lib/boss-assignments/progression-config-shared'

// Balance each row inside the available container, including the review dialog.
function columns(count: number, maximum: number) {
  return Math.ceil(count / Math.ceil(count / maximum))
}

function StageLine({
  stages,
  repeat = false
}: {
  stages: string[]
  repeat?: boolean
}) {
  const label = repeat ? 'Repeat' : 'First pass'
  const Icon = repeat ? Repeat2 : Flag
  const compact = columns(stages.length, 5)
  const wide = columns(stages.length, 10)
  return (
    <div className="grid items-center gap-1.5 @min-[42rem]/rule:grid-cols-[7rem_minmax(0,1fr)]">
      <span className="flex items-center gap-2 text-sm font-medium">
        <Icon aria-hidden="true" className="size-4 text-(--accent)" />
        {label}
      </span>
      <div className="@container/sequence min-w-0">
        <ol
          aria-label={label}
          style={
            {
              '--compact-columns': compact,
              '--wide-columns': wide
            } as CSSProperties
          }
          className="grid grid-cols-[repeat(var(--compact-columns),minmax(0,2.75rem))] gap-x-3.5 gap-y-1.5 text-sm font-semibold tabular-nums @min-[36rem]/sequence:grid-cols-[repeat(var(--wide-columns),minmax(0,2.75rem))]"
        >
          {stages.map((stage, index) => (
            <li key={stage} className="relative grid min-w-0 items-center">
              {index > 0 && (
                <ChevronRight
                  className={
                    'absolute top-1/2 -left-3.5 size-3.5 -translate-y-1/2 text-secondary-wh40k ' +
                    (index % compact === 0 ? 'hidden ' : '') +
                    (index % wide === 0
                      ? '@min-[36rem]/sequence:hidden'
                      : '@min-[36rem]/sequence:block')
                  }
                  aria-hidden="true"
                />
              )}
              <span
                className={
                  'inline-flex min-h-8 min-w-0 items-center justify-center rounded-lg border px-1 py-1 wrap-anywhere ' +
                  (repeat && index === 0
                    ? 'border-(--accent) bg-accent-wh40k text-on-accent-wh40k'
                    : repeat
                      ? 'border-(--accent) bg-(--bg-secondary)'
                      : 'border-(--card-border) bg-(--bg-secondary)')
                }
              >
                {stage}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
export function StageSequence({ rule }: { rule: ProgressionConfig }) {
  return (
    <div className="@container/rule space-y-3">
      <StageLine stages={rule.firstPassSequence} />
      <StageLine stages={rule.loopSequence} repeat />
    </div>
  )
}
