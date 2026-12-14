import { PolicyReader } from './PolicyReader'

export function PrivacyRights({ email }: { email?: string }) {
  return (
    <PolicyReader
      documentKey="privacy-rights"
      title="Your Privacy Rights"
      updated="October 12, 2025"
      date="2025-10-12"
      sections={[
        {
          id: 'overview',
          title: 'Know Your Rights',
          body: (
            <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
              <p>
                You have important rights regarding your personal data. This
                page explains your rights under various privacy laws including
                GDPR, CCPA, and other applicable data protection regulations.
              </p>
            </div>
          )
        },
        {
          id: 'gdpr',
          title: 'Your Rights Under GDPR',
          body: (
            <div className="space-y-2">
              <p>
                If you are located in the European Union, you have the following
                rights:
              </p>
              <div className="mt-3 grid gap-4">
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    1. Right to Information
                  </h3>
                  <p>
                    You have the right to know what personal data we collect and
                    how we use it.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    2. Right of Access
                  </h3>
                  <p>
                    You can request a copy of all personal data we hold about
                    you.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    3. Right to Rectification
                  </h3>
                  <p>
                    You can request corrections to any inaccurate personal data.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    4. Right to Erasure (&quot;Right to Deletion&quot;)
                  </h3>
                  <p>
                    You can request deletion of your personal data in certain
                    circumstances.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    5. Right to Restrict Processing
                  </h3>
                  <p>
                    You can limit how we process your personal data in certain
                    situations.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    6. Right to Data Portability
                  </h3>
                  <p>
                    You can receive your personal data in a structured,
                    machine-readable format.
                  </p>
                </div>
                <div className="space-y-1.5 border-l-2 border-(--card-border) pl-3 sm:pl-4">
                  <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                    7. Right to Object
                  </h3>
                  <p>
                    You can object to processing of your personal data for
                    direct marketing or other purposes.
                  </p>
                </div>
              </div>
            </div>
          )
        },
        {
          id: 'ccpa',
          title: 'California Privacy Rights (CCPA)',
          body: (
            <div className="space-y-2">
              <p>
                If you are a California resident, you have these additional
                rights:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  <strong>Right to Know:</strong> What personal information we
                  collect and how it&#39;s used
                </li>
                <li>
                  <strong>Right to Delete:</strong> Request deletion of your
                  personal information
                </li>
                <li>
                  <strong>Right to Opt-Out:</strong> Opt out of the sale of
                  personal information (we don&#39;t sell data)
                </li>
                <li>
                  <strong>Right to Non-Discrimination:</strong> Equal service
                  regardless of exercising privacy rights
                </li>
              </ul>
              <div className="mt-2">
                <a
                  href="/do-not-sell"
                  className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                >
                  → Visit our CCPA &quot;Do Not Sell&quot; page
                </a>
              </div>
            </div>
          )
        },
        {
          id: 'data-handling',
          title: 'How We Handle Your Data',
          body: (
            <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
              <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                Our Commitment
              </h3>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  We collect only data necessary for guild analytics and
                  gameplay
                </li>
                <li>We don&#39;t sell or rent your personal information</li>
                <li>We use encryption to protect sensitive data</li>
                <li>
                  We limit private data access to guild members and necessary
                  staff; public Explore and leaderboard pages may show obscured
                  values
                </li>
                <li>We regularly review and update our privacy practices</li>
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
                To exercise any of your privacy rights, contact us with the
                following information:
              </p>
              <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
                <h3 className="font-semibold">Required Information:</h3>
                <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                  <li>Your full name and player name</li>
                  <li>Email address associated with your account</li>
                  <li>Guild name and cluster (if applicable)</li>
                  <li>
                    Specific request type (access, deletion, correction, etc.)
                  </li>
                  <li>Proof of identity (for security purposes)</li>
                </ul>
              </div>

              <div className="mt-2">
                <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                  Response Time:
                </h3>
                <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                  <li>
                    <strong>GDPR requests:</strong> Within 30 days (may extend
                    to 60 days for complex requests)
                  </li>
                  <li>
                    <strong>CCPA requests:</strong> Within 45 days (may extend
                    to 90 days for complex requests)
                  </li>
                  <li>
                    <strong>General inquiries:</strong> Within 7 business days
                  </li>
                </ul>
              </div>
            </div>
          )
        },
        {
          id: 'retention',
          title: 'Data Retention',
          body: (
            <div className="space-y-2">
              <p>We retain your personal data only as long as necessary:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  <strong>Active accounts:</strong> While your account remains
                  active
                </li>
                <li>
                  <strong>Inactive accounts:</strong> Up to 2 years after last
                  activity
                </li>
                <li>
                  <strong>Guild analytics:</strong> For historical comparison
                  and guild management
                </li>
                <li>
                  <strong>Legal compliance:</strong> As required by applicable
                  laws
                </li>
              </ul>
              <p className="mt-2 text-sm text-secondary-wh40k">
                You can request deletion of your data at any time, subject to
                legal retention requirements.
              </p>
            </div>
          )
        },
        {
          id: 'supervisory-authority',
          title: 'Supervisory Authority',
          body: (
            <div className="space-y-2">
              <p>
                If you believe we have not handled your privacy rights
                appropriately, you have the right to lodge a complaint with:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>
                  <strong>EU residents:</strong> Your local data protection
                  authority
                </li>
                <li>
                  <strong>California residents:</strong> California Attorney
                  General&#39;s Office
                </li>
                <li>
                  <strong>Others:</strong> Your local privacy or consumer
                  protection agency
                </li>
              </ul>
            </div>
          )
        },
        {
          id: 'contact',
          title: 'Contact Information',
          body: (
            <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
              <h3 className="text-base font-semibold leading-snug tracking-tight sm:text-lg">
                Privacy Officer
              </h3>
              <ul className="space-y-1">
                {email ? (
                  <li>
                    <strong>Email:</strong> {email}
                  </li>
                ) : null}
                <li>
                  <strong>Subject Line:</strong> Privacy Rights Request
                </li>
                <li>
                  <strong>Response Time:</strong> Within 7 business days
                </li>
              </ul>
            </div>
          )
        },
        {
          id: 'related',
          title: 'Related Information',
          body: (
            <div className="space-y-2">
              <p>For additional privacy information, please see:</p>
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
                    href="/do-not-sell"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Do Not Sell My Personal Information (CCPA)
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
              </ul>
            </div>
          )
        }
      ]}
    />
  )
}
