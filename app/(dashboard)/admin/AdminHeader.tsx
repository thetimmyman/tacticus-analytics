'use client'
import { useSearchParams } from 'next/navigation'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'

export function useAdminSeason() {
  const season = useSearchParams()?.get('season')
  return season && /^\d{1,6}$/.test(season) ? season : null
}

export function AdminHeader({
  title,
  description,
  actions,
  meta,
  dashboard = false
}: {
  title: string
  description?: string
  actions?: ReactNode
  meta?: ReactNode
  dashboard?: boolean
}) {
  const season = useAdminSeason()
  return (
    <div>
      <Link
        href={getHrefWithSeason(
          dashboard ? '/home' : '/admin/feature-releases',
          season
        )}
        prefetch={false}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-secondary-wh40k hover:text-primary-wh40k hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {dashboard ? 'Back to home' : 'Admin dashboard'}
      </Link>
      <PageHeader
        inlineActions={dashboard}
        title={title}
        description={description}
        actions={actions}
        meta={meta}
      />
    </div>
  )
}
