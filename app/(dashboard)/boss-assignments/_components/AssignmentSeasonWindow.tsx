'use client'

import { useTransition, useCallback } from 'react'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import {
  SeasonSelectorPills,
  type SeasonOption
} from '@/app/components/ui/SeasonSelectorPills'

export interface AssignmentSeasonWindowProps {
  options: SeasonOption[]
  value: string
}

export function AssignmentSeasonWindow({
  options,
  value
}: AssignmentSeasonWindowProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [pending, startTransition] = useTransition()
  const handleChange = useCallback(
    (nextSeason: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('season', nextSeason)
      startTransition(() => router.push(`${pathname}?${params.toString()}`))
    },
    [router, pathname, searchParams]
  )

  return (
    <div
      aria-busy={pending}
      className="flex flex-wrap items-center justify-start gap-x-3 text-sm text-primary-wh40k"
    >
      <span className="hidden font-semibold sm:block">
        {pending ? 'Loading season…' : 'Raid season'}
      </span>
      <label className="flex w-full items-center justify-between gap-3 font-medium sm:hidden">
        {pending ? 'Loading…' : 'Raid season'}
        <select
          aria-label="Assignment season"
          className="input-wh40k min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm font-semibold"
          value={value}
          onChange={(event) => handleChange(event.target.value)}
          disabled={pending}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="hidden min-w-0 sm:block">
        <SeasonSelectorPills
          className="[&_button]:whitespace-nowrap [&_button]:normal-case [&_button]:tracking-normal [&_button]:sm:text-sm [&_button]:sm:px-3 [&_button]:sm:flex-none"
          options={options}
          value={value}
          onChange={handleChange}
          ariaLabel="Assignment season"
        />
      </div>
    </div>
  )
}
