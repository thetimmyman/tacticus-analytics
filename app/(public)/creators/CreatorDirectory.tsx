import { CommunityHeader, communityLayout } from '../CommunityHeader'
import { ContentCreators } from '@/app/components/homepage/ContentCreators'
import { CreatorRequest } from './CreatorRequest'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'
import { ArrowRight, ArrowUpRight } from 'lucide-react'

export function CreatorDirectory({ email }: { email: string }) {
  return (
    <div className={communityLayout}>
      <CommunityHeader
        current="creators"
        title="Creators and tools"
        actions={<CreatorRequest email={email} />}
      />
      <ContentCreators />
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-(--card-border) pt-2 text-sm">
        <p className="text-secondary-wh40k">
          Share a strategy, meet other creators or set up your guild.
        </p>
        <div className="flex flex-wrap gap-x-4">
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg font-semibold text-(--accent) hover:underline"
          >
            Join our Discord
            <ArrowUpRight className="size-4" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <Link
            href="/onboarding"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg font-semibold text-(--accent) hover:underline"
          >
            Start onboarding
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
