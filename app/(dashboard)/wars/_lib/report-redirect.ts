import { redirect } from 'next/navigation'

export type ReportLink = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Keep raid and war filters when opening a saved report link. */
export async function redirectToReport(
  path: string,
  { searchParams }: ReportLink
): Promise<never> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value))
      value.forEach((entry) => params.append(key, entry))
    else if (value !== undefined) params.set(key, value)
  }
  const query = params.toString()

  redirect(path + (query ? '?' + query : ''))
}
