import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Panel } from '@tacticus/ui-kit'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'
import type { ReactNode } from 'react'
import { LifetimeStats } from './LifetimeStats'
import { MentionsReceivedChart } from './MentionsReceivedChart'

export function ProfileOverview({
  id,
  local,
  statsHref,
  children
}: {
  id: 'api-key'
  local: boolean
  statsHref?: string
  children: ReactNode
}) {
  return (
    <>
      <div
        id={id}
        tabIndex={-1}
        className="scroll-mt-20 rounded-xl focus-visible:outline-2 focus-visible:outline-(--primary)"
      >
        {local ? (
          <DesktopCredentialGuide />
        ) : (
          <Panel title="Tacticus API key" headingLevel={2}>
            {children}
          </Panel>
        )}
      </div>
      <div
        className={
          'grid min-w-0 gap-(--kit-gap) ' +
          (local ? '' : 'xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]')
        }
      >
        <Panel
          title="Lifetime activity"
          headingLevel={2}
          meta="Across recorded raids and guild wars"
        >
          <LifetimeStats />
          {statsHref && (
            <Link
              href={statsHref}
              className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-semibold hover:underline"
            >
              View my stats
              <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          )}
        </Panel>
        {!local && (
          <Panel
            title="Role mentions"
            headingLevel={2}
            meta="Automated guild alerts · Last 7 days"
          >
            <MentionsReceivedChart />
          </Panel>
        )}
      </div>
    </>
  )
}
