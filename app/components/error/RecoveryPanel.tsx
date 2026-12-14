import { RouteEmblem } from '@/app/components/ui/RouteEmblem'
import type { ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Compass,
  KeyRound,
  RefreshCw,
  ShieldLock,
  Wrench
} from 'lucide-react'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { AnalyticsIcon } from '@/app/components/icons/AnalyticsIcon'
import type { RecoveryNotice } from './recovery'

const badges = {
  'sign-in': KeyRound,
  missing: Compass,
  access: ShieldLock,
  pending: Clock3,
  failure: Wrench
}
const primary =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none'
const secondary =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border border-(--card-border) px-4 py-2 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

export function RecoveryPanel({
  notice,
  retry,
  reference,
  children,
  embedded = false
}: {
  notice: RecoveryNotice
  retry?: () => void
  reference?: string
  children?: ReactNode
  embedded?: boolean
}) {
  const pending = notice.kind === 'pending'
  return (
    <div
      className={
        'mx-auto w-full max-w-xl space-y-3 text-primary-wh40k ' +
        (embedded ? 'py-3 sm:py-8' : 'px-3 py-4 sm:px-6 sm:py-12')
      }
    >
      {!embedded && (
        <Link
          href="/"
          className="mx-auto flex min-h-11 w-fit items-center justify-center gap-2 rounded-lg text-base font-bold tracking-tight text-primary-wh40k hover:underline"
        >
          <AnalyticsIcon />
          Tacticus Analytics
        </Link>
      )}
      <div className="overflow-hidden rounded-2xl border border-(--card-border) bg-(--card-bg) shadow-sm">
        <div className="space-y-4 px-4 pt-4 pb-3 text-center sm:space-y-5 sm:px-7 sm:py-6">
          <RouteEmblem
            icon={badges[notice.kind]}
            dashed={notice.kind === 'missing'}
          />
          <div
            className="space-y-2 text-balance wrap-anywhere"
            role={pending ? 'status' : undefined}
          >
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-primary-wh40k sm:text-3xl">
              {notice.title}
            </h1>
            <p className="text-base leading-snug">{notice.message}</p>
            {notice.guidance && (
              <p className="text-sm leading-snug text-secondary-wh40k">
                {notice.guidance}
              </p>
            )}
          </div>
          {children}
          <div className="flex flex-wrap justify-center gap-2">
            {retry && (
              <button type="button" className={primary} onClick={retry}>
                <RefreshCw aria-hidden="true" className="size-4" />
                Try again
              </button>
            )}
            <Link
              className={retry ? secondary : primary}
              prefetch={false}
              href={notice.primary.href}
            >
              {notice.primary.label}
              {!retry && (
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              )}
            </Link>
            {!retry && notice.secondary && (
              <Link
                className={secondary}
                prefetch={false}
                href={notice.secondary.href}
              >
                {notice.secondary.label}
              </Link>
            )}
          </div>
        </div>
        {(notice.code || reference || notice.help) && (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 border-t border-(--card-border) bg-(--hover-bg) px-4 sm:px-6">
            {(reference || notice.code) && (
              <div className="min-w-0 py-3 text-xs text-secondary-wh40k">
                <span>{reference ? 'Error ID' : 'Reference'} </span>
                <code className="font-semibold wrap-anywhere">
                  {reference || notice.code}
                </code>
              </div>
            )}
            {notice.help && (
              <Link
                href={notice.help.href}
                prefetch={false}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-semibold text-(--accent) hover:underline"
              >
                {notice.help.label}
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
