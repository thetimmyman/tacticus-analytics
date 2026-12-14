'use client'
import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { formatDamage } from '@tacticus/app-core/formatters'
import { chartPositions, type LapMetric, type ScoredLap } from './report-laps'

function tick(value: number) {
  return value < 1000
    ? String(Number(value.toFixed(1)))
    : formatDamage(value, 1)
}

export function LapChart({
  laps,
  metric,
  active,
  select
}: {
  laps: ScoredLap[]
  metric: LapMetric
  active: ScoredLap
  select: (lap: ScoredLap) => void
}) {
  const fill = useId()
  const strip = useRef<HTMLDivElement>(null)
  const points = chartPositions(laps, metric)
  const peak = Math.max(1, ...points.map((point) => point[metric]))
  const span = (points.at(-1)?.label ?? 0) - (points[0]?.label ?? 0)
  const name = metric === 'tokenCount' ? 'tokens' : 'average damage'
  const list = () => Array.from(strip.current?.querySelectorAll('button') ?? [])
  const reveal = () => {
    const node = strip.current
    const current = node?.querySelector('button[aria-checked=true]')
    if (!node || !current) return
    const area = node.getBoundingClientRect(),
      target = current.getBoundingClientRect()
    if (target.right > area.right)
      node.scrollLeft += target.right - area.right + 2
    if (target.left < area.left) node.scrollLeft -= area.left - target.left + 2
  }
  useEffect(() => {
    reveal()
    const node = strip.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(reveal)
    observer.observe(node)
    return () => observer.disconnect()
  }, [active, metric])
  function move(event: KeyboardEvent, index: number) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      Home: 0,
      End: laps.length - 1
    }
    const next = keys[event.key]
    if (typeof next !== 'number') return
    event.preventDefault()
    const targetIndex = (next + laps.length) % laps.length
    const target = laps[targetIndex]
    if (target) {
      select(target)
      list()[targetIndex]?.focus({ preventScroll: true })
    }
  }
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
  return (
    <div className="flex min-w-0 gap-1">
      <div
        aria-hidden
        className="flex h-48 shrink-0 flex-col justify-between py-4 text-right text-xs tabular-nums text-secondary-wh40k"
      >
        <span>{tick(peak)}</span>
        <span>{tick(peak / 2)}</span>
        <span>0</span>
      </div>
      <div
        ref={strip}
        role="radiogroup"
        aria-label="Select a scored lap"
        className="min-w-0 grow overflow-x-auto overflow-y-hidden"
      >
        <div
          className="relative h-56"
          style={{ minWidth: Math.min(span, 250) * 54 + 52 }}
        >
          <div className="absolute inset-x-6 top-6 h-36">
            <svg
              className="absolute inset-0 h-full w-full overflow-visible"
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient
                  id={fill}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2="0"
                  y1="0"
                  y2="100"
                >
                  <stop
                    offset="0%"
                    stopColor="var(--accent)"
                    stopOpacity=".25"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--accent)"
                    stopOpacity=".025"
                  />
                </linearGradient>
              </defs>
              {[0, 25, 50, 75, 100].map((y) => (
                <line
                  key={y}
                  x1={0}
                  x2={100}
                  y1={y}
                  y2={y}
                  stroke="var(--card-border)"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray={y === 100 ? undefined : '3 5'}
                />
              ))}
              {points.map((p, i) => {
                const prev = points[i - 1]
                if (!prev) return null
                const gap = p.label - prev.label > 1
                return (
                  <g key={p.loop}>
                    {!gap && (
                      <polygon
                        points={
                          prev.x +
                          ',100 ' +
                          prev.x +
                          ',' +
                          prev.y +
                          ' ' +
                          p.x +
                          ',' +
                          p.y +
                          ' ' +
                          p.x +
                          ',100'
                        }
                        fill={'url(#' + fill + ')'}
                      />
                    )}
                    <line
                      x1={prev.x}
                      y1={prev.y}
                      x2={p.x}
                      y2={p.y}
                      stroke="var(--accent)"
                      strokeLinecap="round"
                      strokeWidth={2.5}
                      strokeDasharray={gap ? '4 6' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )
              })}
            </svg>
            {points.map((point, i) => {
              const selected = point.loop === active.loop
              const left = point.x + '%'
              const label =
                'Lap ' +
                point.label +
                ', ' +
                number.format(point[metric]) +
                ' ' +
                name
              return (
                <div
                  key={point.loop}
                  className="absolute top-0 h-full"
                  style={{ left }}
                >
                  {selected && (
                    <span
                      aria-hidden
                      className="absolute top-0 bottom-0 border-l border-dashed border-(--text-secondary)"
                    />
                  )}
                  <button
                    type="button"
                    role="radio"
                    aria-label={label}
                    title={label}
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => select(laps[i]!)}
                    onKeyDown={(event) => move(event, i)}
                    style={{ top: point.y + '%' }}
                    className="group absolute left-0 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--text-primary)"
                  >
                    <span
                      aria-hidden
                      className={
                        'rounded-full border-2 border-(--accent) group-hover:ring-4 group-hover:ring-(--accent)/25 ' +
                        (selected
                          ? 'size-3.5 bg-(--accent) ring-4 ring-(--accent)/25'
                          : 'size-2.5 bg-(--dropdown-bg-solid)')
                      }
                    />
                  </button>
                  <span
                    aria-hidden
                    className={
                      'pointer-events-none absolute top-[calc(100%+1.45rem)] left-0 -translate-x-1/2 text-xs tabular-nums whitespace-nowrap ' +
                      (selected
                        ? 'font-bold text-(--accent)'
                        : 'text-secondary-wh40k')
                    }
                  >
                    Lap {point.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
