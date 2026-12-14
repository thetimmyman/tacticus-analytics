'use client'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { ChromeLink as Link } from './ChromeLink'
import { Avatar } from '@tacticus/ui-kit'
import { RadixDropdownMenuItem } from '@tacticus/ui-kit/radix-dropdown'
import { LogOut, ChevronRight } from 'lucide-react'
import { MemberName } from '@/app/components/ui/MemberName'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import type {
  AccountNavigationProfile,
  AccountNavigationUser
} from './account-navigation'
import type { Workspace } from './workspaces'

interface IdentityProps {
  currentSeason: string | null
  effectiveRole?: string | null
  guildDisplayLabel: string
  inactiveNavigation: boolean
  profile?: AccountNavigationProfile | null
  user: AccountNavigationUser
  variant: 'desktop' | 'mobile'
}

export function AccountIdentity({
  workspaces,
  ...props
}: IdentityProps & { workspaces: Workspace[] }) {
  const linked = workspaces.some((group) =>
    group.sections.some((s) => s.href === '/profile')
  )
  return linked ? (
    <RadixDropdownMenuItem asChild>
      <AccountMenuHeader {...props} />
    </RadixDropdownMenuItem>
  ) : (
    <AccountMenuHeader {...props} hideLink />
  )
}

type HeaderProps = IdentityProps & { hideLink?: boolean } & Omit<
    ComponentPropsWithoutRef<'a'>,
    'href'
  >
export const AccountMenuHeader = forwardRef<HTMLAnchorElement, HeaderProps>(
  function AccountMenuHeader(
    {
      currentSeason,
      effectiveRole,
      guildDisplayLabel,
      inactiveNavigation,
      profile,
      user,
      variant,
      hideLink = false,
      className,
      ...props
    },
    ref
  ) {
    const mobile = variant === 'mobile'
    const identity = (
      <>
        <div className={mobile ? 'size-8 shrink-0' : 'size-10 shrink-0'}>
          <Avatar
            displayName={profile?.display_name || user.email || 'User'}
            guildCode={profile?.guild_code || 'DEFAULT'}
            size={mobile ? 'sm' : 'md'}
            avatarUrl={profile?.avatar_url}
          />
        </div>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p className="text-sm font-semibold text-primary-wh40k">
            <MemberName value={profile?.display_name || user.email} />
          </p>
          <p className="mt-0.5 text-xs text-secondary-wh40k">
            {guildDisplayLabel} ·{' '}
            {inactiveNavigation ? (
              'INACTIVE'
            ) : effectiveRole && effectiveRole !== profile?.role ? (
              <span>{effectiveRole.toUpperCase()} (temp)</span>
            ) : (
              profile?.role?.toUpperCase() || 'MEMBER'
            )}
          </p>
        </div>
      </>
    )
    const base =
      'flex min-h-11 w-full items-center gap-3 border-b border-(--card-border) p-3'
    if (inactiveNavigation || hideLink)
      return <div className={base}>{identity}</div>
    return (
      <Link
        {...props}
        ref={ref}
        href={getHrefWithSeason('/profile', currentSeason)}
        className={
          base +
          ' rounded-lg hover:bg-(--hover-bg)! focus:bg-(--hover-bg)! focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-(--text-primary) ' +
          (className ?? '')
        }
      >
        {identity}
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary-wh40k">
          Profile <ChevronRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
    )
  }
)

interface AccountMenuLogoutProps {
  onLogout: () => void
  variant: 'desktop' | 'mobile'
}

export function AccountMenuLogout({
  onLogout,
  variant
}: AccountMenuLogoutProps) {
  const isMobile = variant === 'mobile'

  if (process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop') return null
  return (
    <div className={isMobile ? 'p-2' : 'p-3'}>
      <RadixDropdownMenuItem asChild>
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-(--card-border) px-3 py-2 text-primary-wh40k! hover:text-primary-wh40k! focus:text-primary-wh40k! hover:bg-(--hover-bg)! focus:bg-(--hover-bg)! focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-(--text-primary)"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className={`${isMobile ? 'text-xs' : 'text-sm'} font-semibold`}>
            Logout
          </span>
        </button>
      </RadixDropdownMenuItem>
    </div>
  )
}
