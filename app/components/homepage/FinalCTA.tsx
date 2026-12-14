import Link from 'next/link'
import { DiscordButton } from '@tacticus/ui-kit/BrandButton'
import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'

export function FinalCTA() {
  return (
    <section className="border-y border-(--card-border) bg-(--dropdown-bg-solid)">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-4 py-7 sm:px-6 lg:px-8">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-primary-wh40k">
            Tacticus community
          </h2>
          <p className="mt-1 text-sm text-secondary-wh40k">
            Find guides, planning tools and advice from other players.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/creators"
            className="inline-flex min-h-11 items-center rounded-lg border border-(--card-border) bg-card-bg px-3 text-sm font-semibold text-primary-wh40k hover:border-(--primary) focus-visible:outline-2"
          >
            Creators &amp; tools
          </Link>
          <DiscordButton
            as="a"
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold"
            showIcon={true}
          >
            Join Discord<span className="sr-only"> (opens in a new tab)</span>
          </DiscordButton>
        </div>
      </div>
    </section>
  )
}
