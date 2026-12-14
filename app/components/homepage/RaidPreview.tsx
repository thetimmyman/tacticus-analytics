'use client'

import { useId, useState } from 'react'
import { formatNumber } from '@tacticus/app-core/formatters'
import { SegmentedToggle } from '@tacticus/ui-kit/SegmentedToggle'
import { ChartNoAxesCombined } from 'lucide-react'

// Illustrative cumulative damage, in thousands. No account or guild reads.
const examples = {
  Magnus: {
    name: 'Magnus the Red',
    portrait: 'magnus',
    tokens: 24,
    history: [900, 1840, 3910, 4050, 6100, 7380, 9600]
  },
  Mortarion: {
    name: 'Mortarion',
    portrait: 'mortarion',
    tokens: 27,
    history: [1140, 2430, 2990, 4840, 6850, 7150, 8100]
  },
  Ghazghkull: {
    name: 'Ghazghkull Thraka',
    portrait: 'ghazghkull',
    tokens: 28,
    history: [1050, 3250, 4250, 5700, 5950, 10100, 12600]
  }
}
type Boss = keyof typeof examples
const options = (Object.keys(examples) as Boss[]).map((value) => ({
  value,
  label: value
}))

function DamageHistory({ history }: { history: number[] }) {
  const fill = useId()
  const peak = Math.max(...history)
  const points = history.map((value, index) => ({
    x: 8 + index * 68,
    y: 112 - (value / peak) * 100
  }))
  const path = points
    .map(({ x, y }, index) => `${index ? 'L' : 'M'}${x} ${y}`)
    .join(' ')

  return (
    <figure className="min-w-0">
      <figcaption className="flex justify-between gap-2 text-xs text-secondary-wh40k">
        <span>Guild damage</span>
        <span>7 days</span>
      </figcaption>
      <svg
        viewBox="0 0 424 120"
        className="mt-1 w-full text-(--primary)"
        role="img"
        aria-label={`Cumulative damage by day: ${history.map((n) => formatNumber(n * 1000)).join(', ')}`}
      >
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".42" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[12, 37, 62, 87, 112].map((y) => (
          <path
            key={y}
            d={`M8 ${y}H416`}
            stroke="var(--card-border)"
            strokeDasharray="4 5"
          />
        ))}
        <path d={`${path} V112 H8 Z`} fill={`url(#${fill})`} />
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {points.map(({ x, y }, index) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r={index === points.length - 1 ? 5 : 3.5}
            fill="var(--dropdown-bg-solid)"
            stroke="currentColor"
            strokeWidth="2.5"
          />
        ))}
      </svg>
      <div
        aria-hidden="true"
        className="flex justify-between text-xs text-secondary-wh40k"
      >
        <span>Day 1</span>
        <span>Day 4</span>
        <span>Day 7</span>
      </div>
    </figure>
  )
}

export function RaidPreview() {
  const [selected, setSelected] = useState<Boss>('Magnus')
  const boss = examples[selected]
  const damage = Math.max(...boss.history) * 1000

  return (
    <section
      aria-label="Sample raid report"
      className="relative min-w-0 overflow-hidden text-primary-wh40k rounded-2xl border border-[color-mix(in_srgb,var(--primary)_35%,var(--card-border))] bg-(--dropdown-bg-solid) shadow-[0_24px_72px_-36px_var(--modal-overlay-bg)]"
    >
      <div className="flex items-center gap-2 border-b border-(--card-border) bg-card-bg px-4 py-3 sm:px-6">
        <ChartNoAxesCombined
          className="size-5 text-(--primary)"
          aria-hidden="true"
        />
        <h2 className="text-sm font-semibold">Raid report</h2>
        <span className="ml-auto rounded-md border border-(--card-border) px-2 py-0.5 text-xs font-medium text-secondary-wh40k">
          Sample data
        </span>
      </div>
      <div className="px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-5">
        <SegmentedToggle
          label="Sample boss"
          options={options}
          value={selected}
          onChange={setSelected}
          className="w-full [&>button]:min-h-11 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:text-sm"
        />
        <div
          aria-live="polite"
          aria-atomic="true"
          className="my-4 flex items-center gap-3 sm:my-5 sm:gap-5"
        >
          <img
            src={`/images/bosses/portraits/${boss.portrait}_main.png`}
            alt=""
            width={96}
            height={112}
            className="h-24 w-20 shrink-0 rounded-xl border border-(--card-border) object-cover object-top sm:h-28 sm:w-24"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold tracking-tight sm:text-xl">
              {boss.name}
            </h3>
            <p className="mt-1 text-3xl leading-none font-bold tracking-tight text-primary-wh40k tabular-nums sm:text-4xl">
              <span className="sr-only">Guild damage </span>
              <span>{formatNumber(damage)}</span>
            </p>
            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm">
              <div className="flex gap-1">
                <dt className="order-last text-secondary-wh40k">tokens</dt>
                <dd className="font-semibold text-primary-wh40k tabular-nums">
                  {boss.tokens}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt className="order-last text-secondary-wh40k">per token</dt>
                <dd className="font-semibold text-primary-wh40k tabular-nums">
                  {formatNumber(damage / boss.tokens)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
        <DamageHistory history={boss.history} />
      </div>
    </section>
  )
}
