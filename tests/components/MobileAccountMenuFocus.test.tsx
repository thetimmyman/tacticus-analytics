import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import {
  RadixDropdownMenu,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuTrigger
} from '@tacticus/ui-kit/radix-dropdown'
import { WorkspaceSectionMenuLink } from '@/app/components/navigation/WorkspaceSectionMenuLink'
import { allThemes, applyThemeToCSS } from '@/app/lib/theme-system'
import { getContrastRatio } from '@/app/lib/utils/contrast'
import { only, paint } from '../helpers/compiled-paint'

vi.mock('next/link', async () => {
  const React = await import('react')
  return {
    default: React.forwardRef<
      HTMLAnchorElement,
      React.ComponentPropsWithoutRef<'a'> & { href: string; prefetch?: boolean }
    >(function MockLink({ href, prefetch: _prefetch, ...props }, ref) {
      return <a ref={ref} href={href} {...props} />
    })
  }
})

const root = () => document.documentElement

describe('mobile account-menu active workspace focus indicator', () => {
  beforeEach(() => root().removeAttribute('style'))
  afterEach(cleanup)

  it.each([
    { label: 'Home', href: '/home' },
    { label: 'Admin dashboard', href: '/admin/feature-releases' },
    { label: 'Raid overrides', href: '/admin/raid-config' }
  ])(
    '$label keeps the focus outline and legible active text inside the menu',
    async ({ label, href }) => {
      const view = render(
        <RadixDropdownMenu open>
          <RadixDropdownMenuTrigger asChild>
            <button type="button">Open menu</button>
          </RadixDropdownMenuTrigger>
          <RadixDropdownMenuContent>
            <RadixDropdownMenuItem asChild>
              <WorkspaceSectionMenuLink
                currentSeason="90"
                pathname={href}
                section={{ href, label }}
                variant="mobile"
              />
            </RadixDropdownMenuItem>
            <RadixDropdownMenuItem asChild>
              <WorkspaceSectionMenuLink
                currentSeason="90"
                pathname={href}
                section={{ href: '/explore', label: 'Explore' }}
                variant="mobile"
              />
            </RadixDropdownMenuItem>
          </RadixDropdownMenuContent>
        </RadixDropdownMenu>
      )

      const activeLink = screen.getByRole('menuitem', { name: label })
      expect(activeLink.getAttribute('href')).toBe(href + '?season=90')
      const labelSpan = activeLink.querySelector('span')
      expect(labelSpan).not.toBeNull()
      expect(labelSpan?.className).toContain('text-on-cta-wh40k')

      const classes = activeLink.className
      view.unmount()
      const { rest, hover, states } = await paint(classes)
      expect(only(rest, '--tw-outline-style')).toBe('none')
      expect(only(rest, 'outline-style')).toBe('none')
      expect(only(hover, 'filter')).toBe('none')

      const focusVisible = states[':focus-visible']
      expect(focusVisible).toBeDefined()
      expect(only(focusVisible!, '--tw-outline-style')).toBe('solid')
      expect(only(focusVisible!, 'outline-width')).toBe('2px')
      expect(only(focusVisible!, 'outline-offset')).toBe('2px')
      expect(only(focusVisible!, 'outline-color')).toBe('var(--text-primary)')
      expect(focusVisible!['outline-style']?.map((e) => e.value)).toEqual(
        expect.arrayContaining(['solid'])
      )
      expect(only(focusVisible!, 'z-index')).toBe('10')
    }
  )

  it.each(Object.entries(allThemes))(
    '%s: active focus outline clears >= 4.5:1 against --dropdown-bg-solid and preserves --on-cta along the gradient',
    (code, theme) => {
      applyThemeToCSS(theme)
      const style = root().style
      const outlineColor = style.getPropertyValue('--text-primary').trim()
      const dropdownBg = style.getPropertyValue('--dropdown-bg-solid').trim()
      const ctaFrom = style.getPropertyValue('--cta-from').trim()
      const ctaTo = style.getPropertyValue('--cta-to').trim()
      const onCta = style.getPropertyValue('--on-cta').trim()

      const outlineContrast = getContrastRatio(outlineColor, dropdownBg)
      expect(
        outlineContrast,
        `${code}: outline ${outlineColor} on ${dropdownBg}`
      ).toBeGreaterThanOrEqual(4.5)

      expect(
        getContrastRatio(onCta, ctaFrom),
        `${code}: ${onCta} on ${ctaFrom}`
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        getContrastRatio(onCta, ctaTo),
        `${code}: ${onCta} on ${ctaTo}`
      ).toBeGreaterThanOrEqual(4.5)
    }
  )
})
