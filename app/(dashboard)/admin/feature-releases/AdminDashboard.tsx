'use client'

import dynamic from 'next/dynamic'
import { AdminSections } from './AdminSections'

const loading = () => (
  <p role="status" className="py-3 text-sm text-secondary-wh40k">
    Loading section…
  </p>
)

const Users = dynamic(
  () => import('./UserManager').then((module) => module.UserManager),
  { loading }
)
const Homepage = dynamic(
  () => import('./CarouselManager').then((module) => module.CarouselManager),
  { loading }
)
const Activity = dynamic(
  () =>
    import('./ActivityAnalytics').then((module) => module.ActivityAnalytics),
  { loading }
)
const Thresholds = dynamic(
  () =>
    import('./GlobalThresholdsManager').then(
      (module) => module.GlobalThresholdsManager
    ),
  { loading }
)

export function AdminDashboard({
  selfHosted = false
}: {
  selfHosted?: boolean
}) {
  return (
    <AdminSections
      selfHosted={selfHosted}
      panels={{
        users: <Users />,
        homepage: <Homepage />,
        activity: <Activity />,
        thresholds: <Thresholds />
      }}
    />
  )
}
