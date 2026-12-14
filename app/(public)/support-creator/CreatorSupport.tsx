import {
  ArrowUpRight,
  Coffee,
  Heart,
  MessageCircle,
  Repeat,
  Ticket
} from 'lucide-react'
import { CopyableId } from '@tacticus/ui-kit'
import { support, referralCode } from '@/app/components/homepage/support-links'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'
import { CommunityHeader, communityLayout } from '../CommunityHeader'
const gifts = [
  {
    title: 'One-time tip',
    icon: Coffee,
    body: 'Buy the creator a coffee to help with hosting and maintenance.',
    link: 'Buy Me a Coffee',
    href: support[0].href
  },
  {
    title: 'Ongoing support',
    icon: Repeat,
    body: 'Choose recurring support on Patreon to help fund development and testing.',
    link: 'Visit Patreon',
    href: support[1].href
  }
]
export function CreatorSupport() {
  return (
    <div className={communityLayout}>
      <CommunityHeader
        current="support"
        title="Support the creator"
        description="All features are free. Contributions are optional and help pay for hosting, game updates and community tools."
      />
      <div className="grid min-w-0 gap-(--kit-gap) sm:grid-cols-2">
        {gifts.map(({ title, icon: Icon, body, link, href }) => (
          <section
            key={title}
            className="flex min-w-0 flex-col items-start gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)"
          >
            <div className="flex items-center gap-2">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]">
                <Icon className="size-5 text-(--accent)" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            </div>
            <p className="max-w-prose flex-1 text-sm leading-relaxed text-secondary-wh40k">
              {body}
            </p>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-bold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none"
            >
              {link}
              <ArrowUpRight className="size-4" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </section>
        ))}
      </div>
      <section className="space-y-3 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <Heart className="size-5 text-(--accent)" aria-hidden="true" />
          Other ways to help
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--bg-secondary) p-2">
          <p className="flex items-center gap-2 text-sm">
            <Ticket
              className="size-5 shrink-0 text-(--accent)"
              aria-hidden="true"
            />
            Use this referral code in Warhammer 40,000: Tacticus.
          </p>
          <CopyableId
            label="referral code"
            value={referralCode}
            className="rounded-lg border border-(--card-border) bg-(--card-bg) pl-3 [&_button]:min-h-11 [&_button]:min-w-11 [&_code]:select-all"
          />
        </div>
        <p className="text-sm text-secondary-wh40k">
          Report a bug, suggest a feature or share the app with another guild.
          You can follow upcoming work on the roadmap.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Join our Discord
            <ArrowUpRight className="size-4" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <Link
            href="/community/roadmap"
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
          >
            View roadmap
          </Link>
        </div>
      </section>
    </div>
  )
}
