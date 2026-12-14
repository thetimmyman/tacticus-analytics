import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Suspended from '@/app/(auth)/auth/suspended/page'
import Consent from '@/app/(auth)/oauth/consent/page'

const account = vi.hoisted(() => ({
  getUser: vi.fn(),
  assertUnbanned: vi.fn()
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({ auth: { getUser: account.getUser } })
}))
vi.mock('@/app/lib/api/session-user', () => ({
  assertUnbannedAuthUser: account.assertUnbanned
}))
vi.mock('@/app/(auth)/oauth/consent/OAuthConsentClient', () => ({
  default: () => <p>Review details</p>
}))

function heading() {
  const titles = screen.getAllByRole('heading', { level: 1 })
  expect(titles).toHaveLength(1)
  return titles[0]?.textContent
}
function localLink(label: string, path: string) {
  expect(screen.getByRole('link', { name: label }).getAttribute('href')).toBe(
    path
  )
}

describe('Account notices', () => {
  it('directs people to help without publishing any account identifiers or reasons', () => {
    render(<Suspended />)
    expect(heading()).toMatch(/Account suspended/i)
    expect(screen.getByText(/contact an app administrator/i)).toBeTruthy()
    localLink('Get support', '/faq#report-a-problem')
    localLink('Go home', '/')
  })
  it('offers an exit before account lookup when the connection link is missing', async () => {
    account.getUser.mockClear()
    render(await Consent({ searchParams: Promise.resolve({}) }))
    expect(heading()).toMatch(/link is not valid/)
    expect(account.getUser).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
    localLink('Go home', '/')
  })
  it('keeps the status page available during an account check failure', async () => {
    account.getUser.mockResolvedValue({ data: { user: { id: 'example' } } })
    account.assertUnbanned.mockRejectedValueOnce(new Error('simulated outage'))
    render(
      await Consent({
        searchParams: Promise.resolve({ authorization_id: 'example' })
      })
    )
    expect(heading()).toMatch(/could not check your account/)
    expect(screen.queryByText('Review details')).toBeNull()
    expect(screen.queryByText('simulated outage')).toBeNull()
    localLink('Service status', '/status')
  })
})
