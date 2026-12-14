import type { LucideIcon } from 'lucide-react'

export function RouteEmblem({
  icon: Glyph,
  dashed = false
}: {
  icon: LucideIcon
  dashed?: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex w-full max-w-[19rem] [@media(max-height:420px)]:hidden items-center justify-center text-(--accent)"
    >
      <svg
        focusable="false"
        className="block w-full"
        viewBox="0 0 300 86"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      >
        <g strokeOpacity="0.23">
          <path d="m2 49 28-16 28 16v32m0-32 28-16V1m0 32 28 16M58 81l28-16 28 16m72-32 28-16V1m0 32 28 16v32m0-32 28-16 28 16M186 81l28-16 28 16" />
          <path
            d="M30 33V1m0 0 28 16L86 1m128 0 28 16 28-16v32"
            strokeDasharray="3 4"
          />
        </g>
        <path
          d="M14 60h28l28-16h50m60 0h36l28-16h40"
          strokeWidth="2"
          strokeDasharray={dashed ? '4 5' : undefined}
        />
        <g fill="currentColor">
          <circle cx="14" cy="60" r="3" />
          <circle cx="70" cy="44" r="3" />
          <circle cx="216" cy="44" r="3" />
          <circle cx="284" cy="28" r="3" />
        </g>
        <path
          d="M150 3 185 23v40l-35 20-35-20V23Z"
          fill="currentColor"
          fillOpacity="0.08"
          strokeOpacity="0.45"
        />
        <path
          d="M150 10 179 27v32l-29 17-29-17V27Z"
          fill="currentColor"
          fillOpacity="0.12"
          strokeOpacity="0.8"
        />
      </svg>
      <Glyph className="absolute size-7 min-[380px]:size-8" strokeWidth={1.8} />
    </div>
  )
}
