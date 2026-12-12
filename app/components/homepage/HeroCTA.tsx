import Link from 'next/link'
import { ArrowRight, Globe2 } from 'lucide-react'
import { RaidPreview } from './RaidPreview'
import styles from '../entry.module.css'

export function HeroCTA() {
  return (
    <div className={styles.stage}>
      <div className="relative mx-auto grid max-w-7xl items-center gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:px-8 lg:py-14 xl:gap-20">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-secondary-wh40k uppercase">
            <span aria-hidden="true" className="h-0.5 w-7 bg-(--primary)" />
            <span className="sm:hidden">Tacticus Analytics</span>
            <span className="hidden sm:inline">Warhammer 40,000: Tacticus</span>
          </p>
          <h1 className="mt-3 text-[clamp(2.25rem,11vw,3.75rem)] leading-[1.02] font-extrabold tracking-[-0.05em] text-primary-wh40k text-balance sm:mt-5 lg:text-[clamp(3.25rem,5.4vw,4.75rem)]">
            Make every <br className="sm:hidden lg:block" />
            <span className={styles.emphasis}>token count.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-secondary-wh40k sm:mt-5 sm:text-lg">
            Compare raid teams, plan your next boss fight and spot unused tokens
            across your guild.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-3">
            <Link
              href="/auth/signup"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-bold text-on-cta-wh40k shadow-sm hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none focus-visible:outline-2 focus-visible:outline-offset-4 sm:px-5 sm:text-base"
            >
              Get started <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              href="/explore"
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-card-bg px-3 text-sm font-semibold text-primary-wh40k hover:border-(--primary) focus-visible:outline-2 focus-visible:outline-offset-4 sm:px-5 sm:text-base"
            >
              <Globe2
                aria-hidden="true"
                className="hidden size-4 min-[360px]:block"
              />
              Explore guilds
            </Link>
          </div>
        </div>
        <RaidPreview />
      </div>
    </div>
  )
}
