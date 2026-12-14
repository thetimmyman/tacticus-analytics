import { ArrowRight, KeyRound, Network, Shield, Users } from 'lucide-react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { RouteEmblem } from '@/app/components/ui/RouteEmblem'

const setup = {
  guild: {
    title: 'Set up your guild',
    summary:
      'Connect your roster and raids so you can see damage, token use and team performance.',
    glyph: Shield,
    steps: [
      [
        'Register the guild',
        'Have the guild code, display name and a leader API key with Guild and Guild Raid read access ready.'
      ],
      [
        'Sync the roster',
        'Start the first import. You can leave the page while it runs.'
      ],
      [
        'Link your player',
        'Use a key with Player read access to match your own roster entry.'
      ]
    ]
  },
  cluster: {
    title: 'Set up a cluster',
    summary:
      'Bring several guilds together for shared leaderboards and coordination.',
    glyph: Network,
    steps: [
      [
        'Start as a leader',
        'Choose Register New Guild in setup to see the cluster controls.'
      ],
      [
        'Name your cluster',
        'Pick a name and a code of 2–10 letters or numbers.'
      ],
      [
        'Connect each guild',
        'Add its code, display name and leader API key, then follow each import.'
      ]
    ]
  }
} as const

const primary =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 py-2 text-sm font-bold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none'
const secondary =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-(--card-border) px-3 py-2 text-sm font-semibold hover:bg-(--hover-bg)'

export function SetupEntry({
  kind,
  signedIn
}: {
  kind: keyof typeof setup
  signedIn: boolean
}) {
  const guide = setup[kind]
  return (
    <div className="mx-auto w-full max-w-4xl space-y-3 text-primary-wh40k md:py-6">
      <div className="grid overflow-hidden rounded-2xl border border-(--card-border) bg-(--card-bg) shadow-sm md:grid-cols-[1fr_1.05fr]">
        <header className="flex flex-col justify-center gap-3 bg-[color-mix(in_srgb,var(--accent)_5%,transparent)] p-4 sm:gap-4 sm:p-6">
          <RouteEmblem icon={guide.glyph} />
          <div className="space-y-2 text-center">
            <h1 className="text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              {guide.title}
            </h1>
            <p className="text-pretty text-sm leading-relaxed text-secondary-wh40k sm:text-base">
              {guide.summary}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={
                signedIn
                  ? '/onboarding/dashboard'
                  : '/auth/login?redirectTo=/onboarding/dashboard'
              }
              className={primary}
            >
              {signedIn ? 'Continue setup' : 'Sign in to set up'}{' '}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            {!signedIn && (
              <Link href="/auth/signup" className={secondary}>
                Create account
              </Link>
            )}
          </div>
        </header>
        <div className="flex flex-col justify-center gap-4 border-t border-(--card-border) p-4 sm:p-6 md:border-t-0 md:border-l">
          <h2 className="text-lg font-bold tracking-tight">What you’ll need</h2>
          <ol className="space-y-4">
            {guide.steps.map(([label, description], i) => (
              <li key={label} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_6%,transparent)] text-sm font-bold tabular-nums"
                >
                  {i + 1}
                </span>
                <div className="space-y-0.5">
                  <h3 className="font-semibold leading-snug">{label}</h3>
                  <p className="text-sm leading-relaxed text-secondary-wh40k">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-(--card-border) bg-(--card-bg) px-4 py-2 text-sm sm:px-5">
        <div className="flex items-center gap-2">
          <Users
            aria-hidden="true"
            className="size-5 shrink-0 text-(--accent)"
          />
          <p>Joining as a player?</p>
        </div>
        <Link
          href="/onboarding/claim"
          className="inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-(--accent) hover:underline"
        >
          <KeyRound aria-hidden="true" className="size-4" />
          Enter invite code
        </Link>
      </div>
    </div>
  )
}
