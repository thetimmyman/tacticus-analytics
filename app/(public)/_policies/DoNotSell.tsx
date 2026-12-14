import { PolicyReader } from './PolicyReader'

export function DoNotSell({ email }: { email?: string }) {
  return (
    <PolicyReader
      documentKey="do-not-sell"
      title="Do Not Sell My Personal Information"
      updated="October 12, 2025"
      date="2025-10-12"
      sections={[
        {
          id: 'california',
          title: 'Your California Privacy Rights',
          body: (
            <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
              <p>
                Under the California Consumer Privacy Act (CCPA) and other
                privacy laws, you have the right to opt out of the sale or
                sharing of your personal information. This page allows you to
                exercise that right.
              </p>
            </div>
          )
        },
        {
          id: 'meaning',
          title: 'What This Means',
          body: (
            <div className="space-y-2">
              <p>When you opt out, we will:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  Stop sharing your personal information with third parties for
                  advertising purposes
                </li>
                <li>Disable personalized advertising features</li>
                <li>
                  Limit data collection to what is necessary for the functioning
                  of our website
                </li>
              </ul>

              <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
                <p>
                  <strong>Please note:</strong> Opting out does not stop all
                  data collection. We still collect basic analytics data to
                  understand how our website is used and to improve our
                  services. Essential functionality will continue to work
                  normally.
                </p>
              </div>
            </div>
          )
        },
        {
          id: 'status',
          title: 'Current Status',
          body: (
            <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
              <p className="font-semibold">We don&apos;t sell your data</p>
              <p className="mt-2 text-sm text-secondary-wh40k">
                Tacticus Analytics does not sell your personal information.
                Public Explore and leaderboard pages may show obscured guild
                values. Members of guilds in the same cluster can view this
                guild&apos;s per-battle data.
              </p>
            </div>
          )
        },
        {
          id: 'sharing',
          title: 'Data Sharing We Do',
          body: (
            <div className="space-y-2">
              <p>
                We only share your information in these limited circumstances:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  <strong>Within Your Guild:</strong> Performance data and
                  statistics with guild members
                </li>
                <li>
                  <strong>Within Your Cluster:</strong> Members of guilds in
                  your cluster can view per-battle data
                </li>
                <li>
                  <strong>Public Surfaces:</strong> Obscured values on Explore
                  and leaderboard pages
                </li>
                <li>
                  <strong>Service Providers:</strong> Technical service
                  providers (hosting, analytics) necessary for operation
                </li>
                <li>
                  <strong>Legal Requirements:</strong> When required by law or
                  legal process
                </li>
              </ul>
            </div>
          )
        },
        {
          id: 'analytics',
          title: 'Third-Party Analytics',
          body: (
            <div className="space-y-2">
              <p>We use Google Analytics to understand website usage:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Data is anonymized and aggregated</li>
                <li>
                  Used only for improving website performance and user
                  experience
                </li>
                <li>
                  You can opt out of Google Analytics tracking through your
                  browser settings
                </li>
                <li>
                  Visit{' '}
                  <a
                    href="https://tools.google.com/dlpage/gaoptout"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Google Analytics Opt-out
                  </a>{' '}
                  for more information
                </li>
              </ul>
            </div>
          )
        },
        {
          id: 'requests',
          title: 'Making Privacy Requests',
          body: (
            <div className="space-y-2">
              <p>
                For privacy-related requests, contact us through Discord or
                GitHub as listed in our Privacy Policy. We&apos;ll respond
                promptly to help with your data privacy needs.
              </p>
            </div>
          )
        },
        {
          id: 'related',
          title: 'Additional Information',
          body: (
            <div className="space-y-2">
              <p>
                For more information about how we handle your personal
                information, please see our:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  <a
                    href="/privacy"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Terms of Use
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy-rights"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Your Privacy Rights (GDPR)
                  </a>
                </li>
              </ul>
            </div>
          )
        },
        {
          id: 'contact',
          title: 'Contact Us',
          body: (
            <div>
              <p>
                If you have any questions or concerns about your privacy rights,
                please contact us:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                {email ? (
                  <li>
                    <strong>Email:</strong> {email}
                  </li>
                ) : null}
                <li>
                  <strong>Subject:</strong> CCPA Privacy Request
                </li>
              </ul>
            </div>
          )
        }
      ]}
    />
  )
}
