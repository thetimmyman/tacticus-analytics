import { PolicyReader } from './PolicyReader'
import { RevealEmail } from './RevealEmail'
export function PrivacyPolicy({ email }: { email?: string }) {
  return (
    <PolicyReader
      documentKey="privacy"
      title="Privacy Policy"
      updated="September 9, 2026"
      date="2026-09-09"
      sections={[
        {
          id: 'collection',
          title: '1. Information We Collect',
          body: (
            <div className="space-y-2">
              <p>
                We collect information you provide directly to us, including:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Account information (email, username, display name)</li>
                <li>Guild information (guild code, guild name, rankings)</li>
                <li>
                  Game data (API keys, battle performance, player statistics)
                </li>
                <li>
                  Guild member data (in-game player names and performance
                  metrics, derived automatically from guild API keys)
                </li>
                <li>Discord integration data (webhook URLs, role IDs)</li>
                <li>Communication preferences and settings</li>
              </ul>
              <p className="mt-2 text-sm text-secondary-wh40k">
                <strong>Note on player names:</strong> Player names displayed in
                the Service are in-game pseudonyms chosen by users within
                Warhammer 40,000: Tacticus. We do not collect real names, email
                addresses, or other personal identifiers of guild members who
                have not registered accounts with our Service.
              </p>
            </div>
          )
        },
        {
          id: 'use',
          title: '2. How We Use Your Information',
          body: (
            <div className="space-y-2">
              <p>We use the information we collect to:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Provide and maintain our services</li>
                <li>Process and display guild raid analytics</li>
                <li>Send Discord notifications (if enabled)</li>
                <li>Communicate with you about your account</li>
                <li>Improve and optimize our services</li>
                <li>Comply with legal obligations</li>
              </ul>
            </div>
          )
        },
        {
          id: 'legal-basis',
          title: '3. Legal Basis for Processing',
          body: (
            <div className="space-y-2">
              <p>
                Processing your account and game data (Section 1) is necessary
                to provide the Service you signed up for &mdash; you supply your
                own Tacticus API key and we return analytics of your own data.
                This relies on{' '}
                <strong>Article 6(1)(b) GDPR, performance of a contract</strong>
                : the Service cannot function without it, so it is not something
                we ask you to consent to.
              </p>
              <p>
                Delivering coaching tasks to Discord is a separate, optional
                feature. The Service works fully without it, so this relies on{' '}
                <strong>Article 6(1)(a) GDPR, your consent</strong>. You can
                decline or withdraw this consent at any time without losing
                access to anything else.
              </p>
            </div>
          )
        },
        {
          id: 'security',
          title: '4. Data Security',
          body: (
            <div>
              <p>
                We implement appropriate technical and organizational measures
                to protect your personal information, including:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Encryption of sensitive data (API keys)</li>
                <li>Secure HTTPS connections</li>
                <li>Row Level Security (RLS) policies in our database</li>
                <li>Regular security audits and updates</li>
              </ul>
            </div>
          )
        },
        {
          id: 'sharing',
          title: '5. Data Sharing',
          body: (
            <div>
              <p>
                We do not sell, trade, or rent your personal information to
                third parties. We may share your information only:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>With your guild members (performance data, statistics)</li>
                <li>With cluster administrators (if you join a cluster)</li>
                <li>
                  With members of guilds in your cluster, who can view
                  per-battle data
                </li>
                <li>
                  On public Explore and leaderboard pages, where selected values
                  may be obscured
                </li>
                <li>When required by law or legal process</li>
                <li>To protect our rights or safety</li>
              </ul>
            </div>
          )
        },
        {
          id: 'retention',
          title: '6. Data Retention',
          body: (
            <div>
              <p>
                We retain your information for as long as your account is active
                or as needed to provide services. You may request deletion of
                your data by contacting us.
              </p>
            </div>
          )
        },
        {
          id: 'rights',
          title: '7. Your Rights',
          body: (
            <div>
              <p>You have the right to:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Access your personal information</li>
                <li>Correct inaccurate data</li>
                <li>Request deletion of your data</li>
                <li>Object to processing of your data</li>
                <li>Export your data</li>
                {/* Named separately: the one thing we hold that cannot be revoked at source. */}
                <li>
                  Withdraw an uploaded game credential at any time, from the
                  Guild War or Replays settings page
                </li>
              </ul>
              <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
                <p>
                  <strong>To exercise these rights:</strong> See our{' '}
                  <a
                    href="/privacy-rights"
                    className="inline-flex min-h-11 items-center rounded-md align-middle font-semibold text-(--accent) underline underline-offset-4"
                  >
                    Privacy Rights
                  </a>{' '}
                  page or contact us directly.
                </p>
              </div>
            </div>
          )
        },
        {
          id: 'cookies',
          title: '8. Cookies',
          body: (
            <div>
              <p>
                We use essential cookies to maintain your session and
                preferences. We do not use tracking or advertising cookies.
              </p>
            </div>
          )
        },
        {
          id: 'children',
          title: "9. Children's Privacy",
          body: (
            <div>
              <p>
                Our services are not directed to children under 13. We do not
                knowingly collect information from children under 13.
              </p>
            </div>
          )
        },
        {
          id: 'changes',
          title: '10. Changes to This Policy',
          body: (
            <div>
              <p>
                We may update this privacy policy from time to time. We will
                notify you of any changes by posting the new policy on this
                page.
              </p>
            </div>
          )
        },
        {
          id: 'contact',
          title: '11. Contact Us',
          body: (
            <div>
              <p>
                If you have any questions about this Privacy Policy, please
                contact us through:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                {email ? (
                  <li>
                    Email: <RevealEmail email={email} />
                  </li>
                ) : null}
                <li>Discord: Join our server via the cluster</li>
                <li>GitHub: Report issues on our repository</li>
              </ul>
            </div>
          )
        }
      ]}
    />
  )
}
