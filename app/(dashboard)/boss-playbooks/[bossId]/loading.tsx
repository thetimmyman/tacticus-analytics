import { Panel } from '@tacticus/ui-kit'
export default function BossPlaybookDetailLoading() {
  return (
    <div role="status" className="min-w-0 space-y-(--kit-gap)">
      <p className="flex min-h-11 items-center text-sm font-medium text-secondary-wh40k">
        Loading playbook…
      </p>
      <div
        aria-hidden
        className="min-w-0 space-y-(--kit-gap) motion-safe:animate-pulse"
      >
        <Panel as="div">
          <div className="flex items-center gap-(--kit-gap)">
            <div className="size-24 shrink-0 rounded-xl bg-(--bg-secondary)" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-1/4 rounded bg-(--bg-secondary)" />
              <div className="h-6 w-2/3 rounded bg-(--bg-secondary)" />
              <div className="h-4 w-4/5 rounded bg-(--bg-secondary)" />
            </div>
          </div>
        </Panel>
        <div className="h-12 max-w-sm rounded-lg border border-(--card-border) bg-(--card-bg)" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-(--kit-gap)">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 rounded-xl border border-(--card-border) bg-(--card-bg)"
            />
          ))}
        </div>
      </div>
    </div>
  )
}
