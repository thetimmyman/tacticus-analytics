import { Heart, UsersRound, ShieldCheck } from 'lucide-react'
import { CommunityHeader, communityLayout } from '../CommunityHeader'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'

export function Contributors({
  clusterName,
  contributors
}: {
  clusterName?: string
  contributors: { name: string }[]
}) {
  return (
    <div className={communityLayout}>
      <CommunityHeader current="thanks" title="Acknowledgements" />
      <section
        aria-label="Contributors"
        className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)"
      >
        <div className="flex items-center gap-3 bg-linear-to-r from-[color-mix(in_srgb,var(--accent)_12%,transparent)] to-transparent p-(--kit-pad)">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl border border-(--card-border) bg-(--card-bg)">
            <Heart className="size-6 text-(--accent)" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1 wrap-anywhere">
            <h2 className="text-lg font-bold tracking-tight">
              Thank you{clusterName ? ', ' + clusterName : ''}
            </h2>
            <p className="text-sm text-secondary-wh40k">
              These contributors helped build Tacticus Analytics and keep it
              useful for guilds.
            </p>
          </div>
        </div>
        <ul className="grid min-w-0 grid-cols-2 gap-1.5 p-(--kit-pad) sm:grid-cols-3 lg:grid-cols-4">
          {contributors.map((person) => (
            <li
              key={person.name}
              className="flex min-w-0 items-center gap-2 rounded-lg bg-(--bg-secondary) px-2 py-3 text-sm font-semibold wrap-anywhere sm:gap-3 sm:px-3"
            >
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full border border-(--card-border) bg-(--card-bg) text-sm font-bold text-(--accent)"
              >
                {Array.from(person.name)[0]?.toUpperCase()}
              </span>
              {person.name}
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
        <h2 className="text-base font-bold">Special thanks</h2>
        <div className="grid gap-3 text-sm text-secondary-wh40k sm:grid-cols-2">
          <p className="flex gap-2">
            <UsersRound
              className="mt-0.5 size-5 shrink-0 text-(--accent)"
              aria-hidden="true"
            />
            To the guild members who shared feedback, reported bugs and tested
            changes during raids.
          </p>
          <p className="flex gap-2">
            <ShieldCheck
              className="mt-0.5 size-5 shrink-0 text-(--accent)"
              aria-hidden="true"
            />
            To the guild leaders who helped shape the dashboard and supported
            its development.
          </p>
        </div>
        {clusterName && (
          <blockquote className="border-l-2 border-(--accent) pl-3 text-sm leading-relaxed wrap-anywhere">
            “From {clusterName} we emerge, united in purpose. Through chaos, we
            find strength. Through war, we find brotherhood.”
          </blockquote>
        )}
        <Link
          href="/support-creator"
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
        >
          How to support the project
        </Link>
      </section>
    </div>
  )
}
