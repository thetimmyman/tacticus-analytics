'use client'
import { useContext } from 'react'
import { ProfileMentions } from './ProfileSections'
import { ProfileReport } from './ProfileReport'

type MentionEntry = { role: string; count: number }
const empty = {
  'no-guild': 'Role mentions are available for members with a linked guild.',
  'no-teams': 'Choose your teams to see matching guild alerts.',
  'no-mapping': 'No matching role alerts are available for your teams.',
  'no-history': 'No role history is available for the past 7 days.'
}
const number = new Intl.NumberFormat('en-US')
export function MentionsReceivedChart() {
  const { revision } = useContext(ProfileMentions)
  return (
    <ProfileReport<{ mentions: MentionEntry[]; reason?: keyof typeof empty }>
      key={revision}
      path="/api/player/mentions-received"
      label="role mentions"
    >
      {({ mentions, reason }) => {
        if (!mentions.length)
          return (
            <div className="text-sm text-secondary-wh40k">
              <p>{empty[reason ?? 'no-history']}</p>
              {reason === 'no-teams' && (
                <a
                  href="#game"
                  className="mt-1 inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-(--accent) underline underline-offset-4"
                >
                  Choose teams
                </a>
              )}
            </div>
          )
        const max = Math.max(1, ...mentions.map((item) => item.count))
        return (
          <ul aria-label="Role mentions" className="space-y-2">
            {mentions.map(({ role, count }) => (
              <li key={role} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 wrap-anywhere">{role}</span>
                  <strong className="tabular-nums">
                    {number.format(count)}
                  </strong>
                </div>
                <div
                  aria-hidden
                  className="h-1.5 rounded-full bg-(--card-border)"
                >
                  <div
                    className="h-full rounded-full bg-(--accent)"
                    style={{ width: (100 * count) / max + '%' }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )
      }}
    </ProfileReport>
  )
}
