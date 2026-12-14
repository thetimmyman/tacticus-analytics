'use client'
export const SKELETON_CARD_COUNT = 6
export function GuildCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex min-h-32 min-w-0 flex-wrap items-center gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) motion-safe:animate-pulse md:min-h-20"
    >
      <div className="size-14 rounded-lg bg-(--hover-bg)" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-3/4 max-w-48 rounded bg-(--hover-bg)" />
        <div className="h-3 w-1/2 max-w-24 rounded bg-(--hover-bg)" />
      </div>
      <div className="size-11 rounded-lg bg-(--hover-bg) md:order-last" />
      <div className="h-8 w-full rounded-lg bg-(--hover-bg) md:w-1/3" />
    </div>
  )
}
