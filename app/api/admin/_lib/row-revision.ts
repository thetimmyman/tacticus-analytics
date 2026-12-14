import { Errors } from '@/app/lib/errors/AppError'

// Keep the database timestamp intact. Converting it to a JS Date before
// comparing would discard fractional digits in the row revision.
export function rowRevision(request: Request): string | null | undefined {
  const expected = request.headers.get('if-match')
  if (expected !== null) {
    if (expected === '"initial"') return null
    const stamp = expected.match(
      /^"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))"$/
    )?.[1]
    if (!stamp || !Number.isFinite(Date.parse(stamp)))
      throw Errors.fromResponse(400, { error: 'Invalid update revision.' })
    return stamp
  }

  return undefined
}

export function nextRevision(expected: string | null) {
  return new Date(
    Math.max(Date.now(), expected ? Date.parse(expected) + 1 : 0)
  ).toISOString()
}
