import { Check, Minus, Shield } from 'lucide-react'
import { SettingsSection } from './SettingsSection'

const sections = [
  {
    name: 'Guild reports',
    items: [
      ['Dashboard, awards and boss reports', 0],
      ['Personal stats', 0],
      ['View boss assignments', 0],
      ['Performance and token reports', 1],
      ['Edit boss assignments', 1],
      ['Manage members', 1]
    ]
  },
  {
    name: 'Guild settings',
    items: [
      ['Update the shared guild API key', 0],
      ['Remove the shared guild API key', 1],
      ['Identity, privacy and analytics', 1],
      ['Set up Discord integrations here', 2],
      ['Promote a member to leader', 2]
    ]
  },
  {
    name: 'Cluster',
    items: [
      ['Shared leaderboards', 0],
      ['Cluster analytics and management', 2],
      ['Create, join or leave a cluster', 2]
    ]
  }
] as const

export function PermissionsMatrixPanel() {
  return (
    <SettingsSection
      title="Guild roles"
      description="Standard access by guild role. Some tools also require an active feature or cluster membership."
      icon={Shield}
    >
      <table className="w-full table-fixed text-left text-xs sm:text-sm">
        <caption className="sr-only">Access by guild role</caption>
        <thead>
          <tr className="border-b border-(--card-border)">
            <th scope="col" className="py-2 font-semibold">
              Action
            </th>
            {['Member', 'Officer', 'Leader'].map((role) => (
              <th
                key={role}
                scope="col"
                className="w-13 py-2 text-center text-xs font-semibold sm:w-1/6 sm:text-sm"
              >
                {role}
              </th>
            ))}
          </tr>
        </thead>
        {sections.map((section) => (
          <tbody key={section.name}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={4}
                className="bg-(--hover-bg) px-1.5 py-2 text-xs font-semibold uppercase tracking-wider text-secondary-wh40k"
              >
                {section.name}
              </th>
            </tr>
            {section.items.map(([name, minimum]) => (
              <tr
                key={name}
                className="border-b border-(--card-border) hover:bg-(--hover-bg)"
              >
                <th scope="row" className="py-2 pr-1 font-medium wrap-anywhere">
                  {name}
                </th>
                {[0, 1, 2].map((role) => (
                  <td className="text-center" key={role}>
                    <span className="sr-only">
                      {role >= minimum ? 'Yes' : 'No'}
                    </span>
                    {role >= minimum ? (
                      <Check
                        aria-hidden="true"
                        className="mx-auto size-4"
                        strokeWidth={3}
                      />
                    ) : (
                      <Minus
                        aria-hidden="true"
                        className="mx-auto size-3 text-secondary-wh40k"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <p className="text-sm text-secondary-wh40k">
        Members can update the shared key from Guild API Key in Settings. Only
        app administrators can permanently delete guild records.
      </p>
    </SettingsSection>
  )
}
