import type { ReactNode } from 'react'
import { PageHeader } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
const sections = [
  ['creators', 'Creators', '/creators'],
  ['roadmap', 'Roadmap', '/community/roadmap'],
  ['support', 'Support', '/support-creator'],
  ['thanks', 'Thanks', '/acknowledgements']
] as const

export const communityLayout =
  'mx-auto w-full max-w-6xl space-y-(--kit-gap) px-3 py-3 text-primary-wh40k sm:px-6 sm:py-5 lg:px-8'

export function CommunityHeader({
  current,
  title,
  description,
  actions
}: {
  current: (typeof sections)[number][0]
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <>
      <nav
        aria-label="Community"
        className="grid min-w-0 grid-cols-4 gap-0.5 border-b border-(--card-border) sm:flex sm:gap-1"
      >
        {sections.map(([key, label, href]) => (
          <Link
            href={href}
            key={key}
            aria-current={current === key ? 'page' : undefined}
            className="inline-flex min-h-11 min-w-0 items-center justify-center rounded-t-lg border-b-2 border-transparent text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) aria-[current=page]:border-(--accent) aria-[current=page]:bg-(--hover-bg) aria-[current=page]:text-primary-wh40k min-[400px]:text-sm sm:px-4"
          >
            {label}
          </Link>
        ))}
      </nav>
      <PageHeader title={title} description={description} actions={actions} />
    </>
  )
}
