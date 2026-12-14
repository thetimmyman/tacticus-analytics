import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'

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
  return (
    <div>
      <Link
        href={dashboard ? '/home' : '/admin/feature-releases'}
        prefetch={false}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-secondary-wh40k hover:text-primary-wh40k hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {dashboard ? 'Back to home' : 'Admin dashboard'}
      </Link>
      <PageHeader
        title={title}
        description={description}
        actions={actions}
        meta={meta}
      />
    </div>
  )
}
