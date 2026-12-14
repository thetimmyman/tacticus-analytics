import { PolicyReader } from './PolicyReader'

export function Terms() {
  return (
    <PolicyReader
      documentKey="terms"
      title="Terms and Conditions"
      updated="August 6, 2026"
      date="2026-08-06"
      footnote={
        <p className="mt-2 text-sm text-secondary-wh40k">
          This is a fan-made project and is not affiliated with, endorsed by, or
          associated with Snowprint Studios or Games Workshop.
        </p>
      }
      sections={[
        {
          id: 'acceptance',
          title: '1. Acceptance of Terms',
          body: (
            <div>
              <p>
                By accessing and using Tacticus Analytics (&quot;the
                Service&quot;), you accept and agree to be bound by the terms
                and provision of this agreement.
              </p>
            </div>
          )
        },
        {
          id: 'service',
          title: '2. Description of Service',
          body: (
            <div>
              <p>
                Tacticus Analytics provides analytics and tracking services for
                Warhammer 40,000: Tacticus guild raids. This includes:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Performance tracking and analytics</li>
                <li>Guild and cluster management tools</li>
                <li>Discord integration services</li>
                <li>Data synchronization with Tacticus API</li>
              </ul>
            </div>
          )
        },
        {
          id: 'accounts',
          title: '3. User Accounts',
          body: (
            <div>
              <p>
                To use certain features of the Service, you must register for an
                account. You agree to:
              </p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Provide accurate, current, and complete information</li>
                <li>Maintain the security of your password and account</li>
                <li>Promptly update your account information</li>
                <li>
                  Accept responsibility for all activities under your account
                </li>
                <li>Not share your API keys with unauthorized parties</li>
              </ul>
            </div>
          )
        },
        {
          id: 'api-keys',
          title: '4. API Key Usage',
          body: (
            <div>
              <p>By providing your Tacticus API keys, you:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Grant us permission to access your game data</li>
                <li>Confirm you have the right to share guild API keys</li>
                <li>
                  Authorize us to process performance data for all members of
                  your guild roster
                </li>
                <li>
                  Represent that you have the authority to make this decision as
                  guild leader or authorized officer
                </li>
                <li>
                  Understand that API keys are used solely for service
                  functionality
                </li>
                <li>
                  Accept that we store API keys securely but cannot guarantee
                  absolute security
                </li>
              </ul>
              <p className="mt-2 text-sm text-secondary-wh40k">
                Guild member data (in-game names and performance statistics) is
                derived automatically from your API key. This data consists of
                in-game pseudonyms and gameplay metrics only—no real-world
                identity information is collected for non-registered guild
                members.
              </p>
            </div>
          )
        },
        {
          id: 'acceptable-use',
          title: '5. Acceptable Use',
          body: (
            <div>
              <p>You agree not to:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Use the Service for any unlawful purpose</li>
                <li>
                  Attempt to gain unauthorized access to any portion of the
                  Service
                </li>
                <li>Interfere with or disrupt the Service</li>
                <li>Submit false or misleading information</li>
                <li>Harass, abuse, or harm other users</li>
                <li>Violate the Tacticus Terms of Service</li>
              </ul>
            </div>
          )
        },
        {
          id: 'cluster-management',
          title: '6. Cluster Management',
          body: (
            <div>
              <p>If you create or manage a cluster:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>You confirm you have permission from all guild leaders</li>
                <li>You are responsible for cluster member management</li>
                <li>You must respect the privacy of cluster members</li>
                <li>You agree to manage the cluster in good faith</li>
              </ul>
            </div>
          )
        },
        {
          id: 'intellectual-property',
          title: '7. Intellectual Property',
          body: (
            <div className="space-y-2">
              <p>
                The Service and its original content are protected by copyright
                and other laws. You agree to respect all intellectual property
                rights.
              </p>

              <div className="space-y-2 rounded-lg border border-(--card-border) bg-(--hover-bg) p-(--kit-pad)">
                <p>
                  <strong>Games Workshop Limited:</strong> Warhammer 40,000:
                  Tacticus © Copyright Games Workshop Limited 2025. Tacticus,
                  the Tacticus logo, GW, Games Workshop, Space Marine, 40K,
                  Warhammer, Warhammer 40,000, 40,000, the &apos;Aquila&apos;
                  Double-headed Eagle logo, and all associated logos,
                  illustrations, images, names, creatures, races, vehicles,
                  locations, weapons, characters, and the distinctive likeness
                  thereof, are either ® or TM, and/or © Games Workshop Limited,
                  variably registered around the world, and used under licence.
                  All rights reserved to their respective owners.
                </p>
                <p>
                  <strong>Snowprint Studios:</strong> &apos;Snowprint&apos;,
                  &apos;Snowprint Studios&apos; and the Snowprint logo ©
                  Copyright Snowprint Studios AB 2025.
                </p>
              </div>
            </div>
          )
        },
        {
          id: 'warranties',
          title: '8. Disclaimer of Warranties',
          body: (
            <div>
              <p className="font-semibold">
                THE SERVICE IS PROVIDED &quot;AS IS&quot; WITHOUT WARRANTY OF
                ANY KIND, EXPRESS OR IMPLIED.
              </p>
              <p className="mt-2">We do not warrant that:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>The Service will be uninterrupted or error-free</li>
                <li>Defects will be corrected</li>
                <li>The Service is free of viruses or harmful components</li>
                <li>The results obtained will be accurate or reliable</li>
              </ul>
            </div>
          )
        },
        {
          id: 'liability',
          title: '9. Limitation of Liability',
          body: (
            <div>
              <p>
                IN NO EVENT SHALL WE BE LIABLE FOR ANY INDIRECT, INCIDENTAL,
                SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING OUT OF YOUR
                USE OF THE SERVICE.
              </p>
            </div>
          )
        },
        {
          id: 'indemnification',
          title: '10. Indemnification',
          body: (
            <div>
              <p>
                You agree to indemnify and hold harmless the Service operators
                from any claims arising from your use of the Service, violation
                of these Terms, or infringement of any rights.
              </p>
            </div>
          )
        },
        {
          id: 'termination',
          title: '11. Termination',
          body: (
            <div>
              <p>
                We may terminate or suspend your account at any time for any
                reason, including breach of these Terms. You may terminate your
                account at any time by contacting us.
              </p>
            </div>
          )
        },
        {
          id: 'changes',
          title: '12. Changes to Terms',
          body: (
            <div>
              <p>
                We reserve the right to modify these terms at any time. We will
                notify users of any material changes. Your continued use of the
                Service constitutes acceptance of the new Terms.
              </p>
            </div>
          )
        },
        {
          id: 'governing-law',
          title: '13. Governing Law',
          body: (
            <div>
              <p>
                These Terms shall be governed by the laws of the jurisdiction in
                which the Service operator resides, without regard to conflict
                of law provisions.
              </p>
            </div>
          )
        },
        {
          id: 'contact',
          title: '14. Contact Information',
          body: (
            <div>
              <p>For questions about these Terms, please contact us through:</p>
              <ul className="mt-2 list-outside list-disc space-y-1.5 pl-5 marker:text-(--accent)">
                <li>Discord: Via the cluster server</li>
                <li>GitHub: Through our repository</li>
              </ul>
            </div>
          )
        }
      ]}
    />
  )
}
