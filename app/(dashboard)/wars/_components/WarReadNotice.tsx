import { Button } from '@tacticus/ui-kit'

export function WarReadNotice({
  area,
  busy,
  retry,
  stale
}: {
  area: string
  busy: boolean
  retry: () => void
  stale: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) p-(--kit-pad) text-sm text-primary-wh40k">
      <p role="alert" className="min-w-0 flex-1 basis-48">
        Couldn’t load {area} data.
        {stale ? ' Showing the last available report.' : ''}
      </p>
      <Button
        className="min-h-11 text-sm"
        variant="outline"
        type="button"
        disabled={busy}
        onClick={retry}
      >
        Retry {area}
      </Button>
    </div>
  )
}
