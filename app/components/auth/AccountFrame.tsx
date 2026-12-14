import type { ReactNode } from 'react'
import Link from 'next/link'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import styles from '../entry.module.css'

/** One reading column for credentials, recovery and verification, even in the tabbed view. */
export function AccountFrame({
  children,
  brandAsTitle = false,
  wide = false
}: {
  children: ReactNode
  brandAsTitle?: boolean
  wide?: boolean
}) {
  const Brand = brandAsTitle ? 'h1' : 'div'
  return (
    <div
      className={`${styles.stage} flex min-h-svh items-center justify-center px-3 py-5 sm:px-6 sm:py-8`}
    >
      <div className={'w-full min-w-0 ' + (wide ? 'max-w-xl' : 'max-w-md')}>
        <Brand className="mb-3 flex justify-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-lg font-bold tracking-tight text-primary-wh40k focus-visible:outline-2"
          >
            <AnalyticsIcon className="size-8" />
            Tacticus Analytics
          </Link>
        </Brand>
        <div className="space-y-5 rounded-2xl border border-(--card-border) bg-(--dropdown-bg-solid) p-4 text-primary-wh40k shadow-xl shadow-black/10 sm:p-6">
          {children}
        </div>
      </div>
    </div>
  )
}
