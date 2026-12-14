import { ArrowRight, Globe2, CircleHelp } from 'lucide-react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import { RaidPreview } from '@/app/components/homepage/RaidPreview'
import styles from '@/app/components/entry.module.css'

export function DownloadsUnavailable({
  status
}: {
  status: 'unavailable' | 'disabled'
}) {
  return (
    <main
      id="main-content"
      className={styles.stage + ' min-h-dvh text-primary-wh40k'}
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-6 px-4 py-3 sm:px-6 sm:py-5 lg:px-8">
        <nav
          aria-label="Downloads navigation"
          className="flex items-center gap-3"
        >
          <Link
            href="/"
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-base font-semibold tracking-tight sm:text-lg"
          >
            <AnalyticsIcon className="size-8 shrink-0" />
            Tacticus Analytics
          </Link>
        </nav>
        <div className="my-auto grid min-w-0 items-center gap-6 pb-4 sm:gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="min-w-0">
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-secondary-wh40k uppercase">
              <span aria-hidden="true" className="h-0.5 w-7 bg-(--primary)" />
              Downloads
            </p>
            <h1 className="text-[clamp(1.875rem,8vw,3.5rem)] leading-[1.06] font-extrabold tracking-[-0.045em] text-balance">
              Tacticus Analytics{' '}
              <span className={styles.emphasis + ' block'}>
                in your browser
              </span>
            </h1>
            <p
              role="status"
              className="mt-4 max-w-prose text-base leading-relaxed text-secondary-wh40k"
            >
              Downloads are currently unavailable.{' '}
              {status === 'disabled'
                ? 'Desktop and mobile apps are on hold. No installer has been published.'
                : 'We couldn’t verify which releases are available. You can still use the web app.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2 sm:gap-3">
              <Link
                href="/"
                prefetch={false}
                className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-3 text-sm font-semibold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none focus-visible:outline-2 focus-visible:outline-offset-4 sm:px-5 sm:text-base"
              >
                Open web app
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/explore"
                prefetch={false}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm font-semibold hover:border-(--primary) focus-visible:outline-2 focus-visible:outline-offset-4 sm:px-5 sm:text-base"
              >
                <Globe2
                  aria-hidden="true"
                  className="hidden size-4 min-[360px]:block"
                />
                Explore guilds
              </Link>
            </div>
            <Link
              href="/faq#join-a-guild"
              prefetch={false}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-secondary-wh40k underline-offset-4 hover:text-primary-wh40k hover:underline"
            >
              <CircleHelp aria-hidden="true" className="size-4" />
              How to get access
            </Link>
          </div>
          <RaidPreview />
        </div>
        <footer className="flex flex-wrap gap-x-5 border-t border-(--card-border) pt-1 text-sm text-secondary-wh40k">
          <Link
            href="/privacy"
            prefetch={false}
            className="inline-flex min-h-11 min-w-11 items-center rounded-md underline-offset-4 hover:underline"
          >
            Privacy policy
          </Link>
          <Link
            href="/terms"
            prefetch={false}
            className="inline-flex min-h-11 min-w-11 items-center rounded-md underline-offset-4 hover:underline"
          >
            Terms
          </Link>
        </footer>
      </div>
    </main>
  )
}
