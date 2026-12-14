import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { ChromeLink as Link } from './ChromeLink'
import { DiscordIcon } from '@/app/components/icons/DiscordIcon'
import { getHrefWithSeason } from '@/app/lib/utils/navigation'
import { isSectionActive } from './section-active'
import type { WorkspaceSection } from './workspaces'

interface WorkspaceSectionMenuLinkProps extends Omit<
  ComponentPropsWithoutRef<'a'>,
  'href'
> {
  currentSeason: string | null
  pathname: string
  section: WorkspaceSection
  variant: 'desktop' | 'mobile'
}

const baseClass =
  'flex min-h-[44px] min-w-0 items-center rounded-lg px-3 py-2.5 text-sm transition-colors'

// Used as a Radix menu item's `asChild`: injected props and ref must reach the
// anchor or roving focus and close-on-select break.
export const WorkspaceSectionMenuLink = forwardRef<
  HTMLAnchorElement,
  WorkspaceSectionMenuLinkProps
>(function WorkspaceSectionMenuLink(
  { currentSeason, pathname, section, variant, className, ...rest },
  ref
) {
  // The dropdown item resets the browser outline. Keep keyboard focus
  // visible on the active gradient as well as plain and external links.
  const focusClass =
    'focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-(--text-primary)'

  const isExternal = section.external || section.href.startsWith('http')
  const href = isExternal
    ? section.href
    : getHrefWithSeason(section.href, currentSeason)
  const isActive = isSectionActive(pathname, section)
  const isDiscord = section.label === 'Discord'
  const spacingClass = variant === 'mobile' ? 'space-x-1.5' : 'gap-2'
  const labelClass =
    'min-w-0 text-sm font-medium whitespace-normal wrap-anywhere'
  const mergeClass = (ownClass: string) =>
    className ? `${ownClass} ${className}` : ownClass

  if (isExternal) {
    return (
      <a
        {...rest}
        ref={ref}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${section.label} (opens in a new tab)`}
        className={mergeClass(
          `${baseClass} ${spacingClass} ${focusClass} hover:bg-(--hover-bg)! focus:bg-(--hover-bg)! bg-(--card-bg)`
        )}
      >
        {isDiscord && (
          <span aria-hidden="true">
            <DiscordIcon
              className={variant === 'mobile' ? 'h-3 w-3' : 'h-4 w-4'}
            />
          </span>
        )}
        <span className={labelClass + ' text-primary-wh40k'}>
          {section.label}
        </span>
        <span
          className="ml-auto text-xs text-secondary-wh40k"
          aria-hidden="true"
        >
          ↗
        </span>
      </a>
    )
  }

  const stateClass = isActive
    ? `bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) hover:filter-none text-on-cta-wh40k`
    : 'hover:bg-(--hover-bg)! focus:bg-(--hover-bg)! bg-(--card-bg)'

  // The mobile menu's item wrapper hands this link its own text colour, which
  // would beat the anchor's label on the active gradient; the label span states it again.
  return (
    <Link
      {...rest}
      ref={ref}
      href={href}
      className={mergeClass(
        `${baseClass} ${spacingClass} ${stateClass} ${focusClass}`
      )}
    >
      <span
        className={
          isActive
            ? `${labelClass} text-on-cta-wh40k`
            : labelClass + ' text-primary-wh40k'
        }
      >
        {section.label}
      </span>
    </Link>
  )
})
