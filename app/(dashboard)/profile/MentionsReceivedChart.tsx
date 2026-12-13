'use client'
import { ProfileReport } from './ProfileReport'

type MentionEntry = { role: string; count: number }
const number = new Intl.NumberFormat('en-US')
export function MentionsReceivedChart() {
  return (
    <ProfileReport<{ mentions: MentionEntry[] }>
      path="/api/player/mentions-received"
      label="role mentions"
    >
      {({ mentions }) => {
        const max = Math.max(0, ...mentions.map((item) => item.count))
        if (!max)
          return (
            <p className="text-sm text-secondary-wh40k">
              No mentions recorded for your roles in the last 7 days.
            </p>
          )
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
