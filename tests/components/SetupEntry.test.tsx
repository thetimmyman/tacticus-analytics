import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import GuildPage from '@/app/(public)/onboarding/guild/page'
import ClusterPage from '@/app/(public)/onboarding/cluster/page'
import { OnboardingNav } from '@/app/components/navigation/OnboardingNav'
import { getCurrentUser } from '@/app/lib/auth'

vi.mock('@/app/lib/auth', () => ({ getCurrentUser: vi.fn() }))
const link = (name: string | RegExp) => screen.getByRole('link', { name })
const pages = [
  { page: GuildPage, heading: 'Set up your guild' },
  { page: ClusterPage, heading: 'Set up a cluster' }
]

describe('Guild setup links', () => {
  it.each(pages)(
    'offers the right sign-in destination at "$heading" before registration',
    async ({ page, heading }) => {
      vi.mocked(getCurrentUser).mockResolvedValueOnce(null)
      render(await page())
      expect(
        screen.getByRole('heading', { level: 1, name: heading })
      ).toBeTruthy()
      expect(link('Sign in to set up').getAttribute('href')).toBe(
        '/auth/login?redirectTo=/onboarding/dashboard'
      )
      expect(link('Create account').getAttribute('href')).toBe('/auth/signup')
      expect(link('Enter invite code').getAttribute('href')).toBe(
        '/onboarding/claim'
      )
      expect(screen.getAllByRole('listitem')).toHaveLength(3)
      expect(screen.queryByText(/has moved|now unified/)).toBeNull()
    }
  )
  it.each(pages)(
    'keeps "$heading" focused on the task when signed in',
    async ({ page }) => {
      vi.mocked(getCurrentUser).mockResolvedValueOnce({
        id: 'example-user'
      } as NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>)
      render(await page())
      expect(link('Continue setup').getAttribute('href')).toBe(
        '/onboarding/dashboard'
      )
      expect(link('Enter invite code').getAttribute('href')).toBe(
        '/onboarding/claim'
      )
      expect(
        screen.queryByRole('link', { name: /sign in|create account/i })
      ).toBeNull()
      expect(document.body.textContent).not.toContain('example-user')
    }
  )
  it('offers setup, exploration, the choice page and sign out in the signed-in header', () => {
    const leave = vi.fn()
    render(<OnboardingNav onLogout={leave} />)
    expect(link('Tacticus Analytics').getAttribute('href')).toBe('/onboarding')
    expect(link('Guild setup').getAttribute('href')).toBe(
      '/onboarding/dashboard'
    )
    expect(link('Explore').getAttribute('href')).toBe('/explore')
    expect(leave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(leave).toHaveBeenCalledTimes(1)
  })
})
