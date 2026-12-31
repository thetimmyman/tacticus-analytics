import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UserMenu } from '@/app/components/navigation/UserMenu'
import { PageFinder } from '@/app/components/navigation/PageFinder'
import { resolveActiveWorkspace } from '@/app/components/navigation/workspaces'
import { ProfileSections } from '@/app/(dashboard)/profile/ProfileSections'
import { replaceProfileUrl } from '@/tests/helpers/profile-history'

vi.mock('next/navigation', () => ({ usePathname: () => '/profile' }))
vi.mock('next/link', async () => {
  const React = await import('react')
  return {
    default: React.forwardRef<
      HTMLAnchorElement,
      React.ComponentPropsWithoutRef<'a'> & { prefetch?: boolean }
    >(function Link({ prefetch: _prefetch, onClick, ...props }, ref) {
      return (
        <a
          ref={ref}
          {...props}
          onClick={(event) => {
            onClick?.(event)
            event.preventDefault()
          }}
        />
      )
    })
  }
})

afterEach(async () => {
  cleanup()
  await replaceProfileUrl('/')
})

async function setup() {
  await replaceProfileUrl('/profile?season=107#privacy')
  const onLogout = vi.fn()
  render(
    <>
      <UserMenu
        currentSeason="107"
        user={{ id: 'example-account' }}
        profile={{
          role: 'member',
          guild_code: 'EXAMPLE',
          display_name: 'Example Member'
        }}
        effectiveRole="member"
        onLogout={onLogout}
      />
      <PageFinder
        workspaces={[resolveActiveWorkspace('/profile')]}
        currentSeason="107"
        pathname="/profile"
      />
      <ProfileSections
        overview={
          <div id="api-key" tabIndex={-1}>
            Example connection
          </div>
        }
        appearance={null}
        game={null}
        access={null}
        privacy={<h1>Privacy settings</h1>}
      />
    </>
  )
  return { user: userEvent.setup(), onLogout }
}

describe('keyboard travel from account navigation', () => {
  it('keeps the menu in one keyboard sequence and restores focus on Escape', async () => {
    const { user, onLogout } = await setup()
    const trigger = screen.getByRole('button', { name: /Open account menu/i })
    await waitFor(() => expect(document.activeElement?.id).toBe('privacy'))
    trigger.focus()
    await user.keyboard('{Enter}')
    const menu = within(await screen.findByRole('menu'))
    const items = menu.getAllByRole('menuitem')
    expect(items[0]).toHaveAccessibleName(/Example Member.*Profile/)
    expect(items.slice(1).map((el) => el.textContent?.trim())).toEqual([
      'My API Key',
      'Guild API Key',
      'Error codes',
      'Logout'
    ])
    await waitFor(() => expect(items[0]).toHaveFocus())
    await user.keyboard('{End}')
    await waitFor(() => expect(items.at(-1)).toHaveFocus())
    const focus = vi.spyOn(trigger, 'focus')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(onLogout).not.toHaveBeenCalled()
  })
  it('returns to the search control without scrolling a long report on Escape', async () => {
    const { user } = await setup()
    const trigger = screen.getByRole('button', { name: /Find a page/ })
    await user.click(trigger)
    await screen.findByRole('dialog')
    const focus = vi.spyOn(trigger, 'focus')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })
  it.each(['menu', 'search'])(
    'leaves focus at the requested panel after closing the %s',
    async (source) => {
      const { user } = await setup()
      expect(
        await screen.findByRole('heading', { name: 'Privacy settings' })
      ).toBeTruthy()
      if (source === 'menu') {
        await user.click(
          screen.getByRole('button', { name: /Open account menu/i })
        )
        const item = within(await screen.findByRole('menu')).getByRole(
          'menuitem',
          { name: 'My API Key' }
        )
        expect(item).toHaveAttribute('href', '/profile?season=107#api-key')
        await user.click(item)
      } else {
        await user.click(screen.getByRole('button', { name: /Find a page/ }))
        await user.type(
          within(screen.getByRole('dialog')).getByRole('searchbox'),
          'my api key{Enter}'
        )
      }
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
      await waitFor(() => expect(document.activeElement?.id).toBe('api-key'))
      expect(screen.getByRole('tabpanel')).toHaveTextContent(
        'Example connection'
      )
    }
  )
})
