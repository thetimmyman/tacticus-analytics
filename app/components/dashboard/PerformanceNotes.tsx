import { ChevronDown } from 'lucide-react'

// Keep explanations available to touch and keyboard users without a hover portal.
export function PerformanceNotes({
  label,
  notes
}: {
  label: string
  notes: string[]
}) {
  return (
    <details className="group/notes min-w-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs font-semibold text-secondary-wh40k hover:text-primary-wh40k">
        {label}
        <ChevronDown
          aria-hidden
          size={15}
          className="group-open/notes:rotate-180"
        />
      </summary>
      <div className="mb-2 grid gap-3 rounded-lg border border-(--card-border) p-3 text-sm text-secondary-wh40k sm:grid-cols-2">
        {notes.map((note) => (
          <p className="whitespace-pre-line wrap-anywhere" key={note}>
            {note}
          </p>
        ))}
      </div>
    </details>
  )
}
