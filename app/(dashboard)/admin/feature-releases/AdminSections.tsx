'use client'

import {
  Activity,
  useCallback,
  useEffect,
  useState,
  type ReactNode
} from 'react'
import {
  Package,
  Route,
  Users,
  ImageIcon,
  ChartNoAxesCombined,
  Gauge
} from 'lucide-react'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { PageTabsSubnav } from '@/app/components/navigation/PageTabsSubnav'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { AdminHeader, useAdminSeason } from '../AdminHeader'

const sections = [
  { value: 'users', label: 'Users', icon: Users },
  { value: 'homepage', label: 'Homepage', icon: ImageIcon },
  { value: 'activity', label: 'Activity', icon: ChartNoAxesCombined },
  { value: 'thresholds', label: 'Thresholds', icon: Gauge }
] as const
type Section = (typeof sections)[number]['value']
const tabs = sections.map(({ value, label, icon: Icon }) => ({
  value,
  label,
  id: 'admin-tab-' + value,
  controls: 'admin-panel-' + value,
  icon: <Icon className="hidden size-4 min-[700px]:block" aria-hidden="true" />
}))
const link =
  'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-(--card-border) px-2 py-2 sm:gap-2 sm:px-3 text-sm font-medium hover:bg-(--hover-bg)'

export function AdminSections({
  selfHosted = false,
  panels
}: {
  selfHosted?: boolean
  panels: Record<Section, ReactNode>
}) {
  const season = useAdminSeason()
  const [active, setActive] = useState<Section>('users')
  const [visited, setVisited] = useState<Section[]>([])
  const open = useCallback((name: string) => {
    const next = sections.find((item) => item.value === name)?.value ?? 'users'
    setActive(next)
    setVisited((previous) =>
      previous.includes(next) ? previous : [...previous, next]
    )
  }, [])
  useEffect(() => {
    const sync = () => open(location.hash.slice(1))
    // Wait for the fragment before mounting any panel. A direct report
    // visit should not start an unrelated account search.
    sync()
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [open])
  function choose(value: string) {
    if (value === active) return
    history.pushState(history.state, '', '#' + value)
    open(value)
  }
  return (
    <div className="mx-auto max-w-7xl space-y-(--kit-gap) text-primary-wh40k">
      <AdminHeader
        dashboard
        title="Admin dashboard"
        actions={
          <>
            <Link
              className={link}
              prefetch={false}
              href={getHrefWithSeason('/admin/raid-config', season)}
            >
              <Route
                aria-hidden="true"
                className="size-4 shrink-0 text-(--accent)"
              />
              Raid overrides
            </Link>
            {selfHosted && (
              <Link
                className={link}
                prefetch={false}
                href={getHrefWithSeason('/admin/deployments', season)}
              >
                <Package
                  aria-hidden="true"
                  className="size-4 shrink-0 text-(--accent)"
                />
                Release information
              </Link>
            )}
          </>
        }
      />
      <PageTabsSubnav
        tabs={tabs}
        ariaLabel="Administration"
        value={active}
        onValueChange={choose}
        className="max-sm:[&_nav]:space-x-0 max-sm:[&_button]:min-w-11 max-sm:[&_button]:flex-1 max-sm:[&_button]:justify-center max-sm:[&_button]:gap-0 max-sm:[&_button]:px-1"
      />
      {sections.map(({ value }) => (
        <section
          role="tabpanel"
          aria-labelledby={'admin-tab-' + value}
          id={'admin-panel-' + value}
          key={value}
          hidden={active !== value}
          tabIndex={0}
          className="min-w-0 scroll-mt-20 rounded-lg"
        >
          {visited.includes(value) ? (
            <Activity mode={active === value ? 'visible' : 'hidden'}>
              {panels[value]}
            </Activity>
          ) : active === value ? (
            <p role="status" className="text-sm text-secondary-wh40k">
              Opening admin tools…
            </p>
          ) : null}
        </section>
      ))}
    </div>
  )
}
