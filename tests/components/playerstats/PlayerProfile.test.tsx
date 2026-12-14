import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ProfileTab } from '@/app/components/playerstats/ProfileTab'

vi.mock('next/navigation', () => ({ usePathname: () => '/player-stats' }))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))

const subject = {
  display_name: 'Example Atlas',
  guild_code: 'EXAMPLE',
  role: 'member' as const,
  primary_boss: 'Magnus',
  is_active: true
}
const base = {
  playerMapping: subject,
  assignments: null,
  resolvedGuildName: 'Example Alliance',
  resolvedGuildCode: 'EXAMPLE',
  selectedSeason: '112',
  userRole: 'officer'
}

it('uses the subject’s role and keeps the selected season when opening assignments', () => {
  render(<ProfileTab {...base} />)
  expect(screen.getByText('Member')).toBeVisible()
  expect(screen.queryByText(/officer/i)).toBeNull()
  expect(screen.getByRole('link', { name: /Magnus the Red/ })).toHaveAttribute(
    'href',
    '/boss?boss=Magnus&season=112'
  )
})

it('distinguishes missing fields from an inactive profile or empty preferences', () => {
  render(
    <ProfileTab
      {...base}
      playerMapping={{
        ...base.playerMapping,
        is_active: null,
        role: null,
        updated_at: 'not-a-date'
      }}
    />
  )
  expect(screen.queryByText('Inactive')).toBeNull()
  expect(screen.queryByText('Invalid Date')).toBeNull()
  expect(screen.queryByText(/officer/i)).toBeNull()
  expect(screen.getByText(/Preferences aren’t available/)).toBeVisible()
})

it('keeps the exact prime name and resolves the main target display name', () => {
  render(
    <ProfileTab
      {...base}
      playerMapping={{
        ...base.playerMapping,
        boss_preferences: {
          side_MagnusPrime: 'avoid',
          main_Mortarian: 'preferred',
          main_Ghazghkull: 'neutral'
        }
      }}
    />
  )
  expect(screen.getByText('MagnusPrime')).toBeVisible()
  expect(screen.getByText('Mortarion')).toBeVisible()
  expect(screen.getByText('Ghazghkull Thraka')).toBeVisible()
})
