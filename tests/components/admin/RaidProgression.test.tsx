import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import RaidConfigPage from '@/app/(dashboard)/admin/raid-config/page'

const app = vi.hoisted(() => ({
  auth: vi.fn(),
  latest: vi.fn(),
  lookup: vi.fn(),
  policy: vi.fn()
}))
vi.mock('@/app/lib/auth', () => ({ requireAuth: app.auth }))
vi.mock('@/app/lib/utils/season', () => ({ getLatestSeason: app.latest }))
vi.mock('@/app/lib/loki/season-configs', () => ({
  getSeasonProgressionConfig: app.lookup,
  getSeasonLoopPolicy: app.policy
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  redirect: (path: string) => {
    throw Error('Redirect to ' + path)
  }
}))
const sample = {
  firstPassSequence: ['L1', 'L2', 'M1'],
  loopSequence: ['L2', 'M1'],
  loopStartStage: 'L2',
  gameVersion: 'Example'
}
const page = (season?: string) =>
  RaidConfigPage({ searchParams: Promise.resolve({ season }) })
beforeEach(() => {
  vi.clearAllMocks()
  app.auth.mockResolvedValue({ profile: { is_app_admin: true } })
  app.latest.mockResolvedValue('108')
  app.lookup.mockReturnValue(sample)
  app.policy.mockReturnValue({ defaulted: false })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ configs: [] }))
  )
})
afterEach(() => vi.unstubAllGlobals())
describe('Season comparison in raid overrides', () => {
  it('checks the app administrator role before resolving a snapshot', async () => {
    app.auth.mockResolvedValue({ profile: { is_app_admin: false } })
    await expect(page('101')).rejects.toThrow('Redirect to /home')
    expect(app.latest).not.toHaveBeenCalled()
    expect(app.lookup).not.toHaveBeenCalled()
  })
  it('shows the selected season even with no overrides and distinguishes the two paths', async () => {
    render(await page('101'))
    await screen.findByText('No guild-specific overrides configured.')
    expect(app.lookup).toHaveBeenCalledWith(101)
    expect(screen.getByRole('heading', { name: 'Season 101' })).toBeTruthy()
    const stages = (name: string) =>
      [...screen.getByRole('list', { name }).querySelectorAll('li')].map(
        (x) => x.textContent
      )
    expect(stages('First pass')).toEqual(['L1', 'L2', 'M1'])
    expect(stages('Repeat')).toEqual(['L2', 'M1'])
    expect(screen.getByText(/Repeats from L2/)).toBeTruthy()
  })
  it('uses the latest season when omitted and labels an assumed loop', async () => {
    app.policy.mockReturnValue({ defaulted: true })
    render(await page())
    await screen.findByText('No guild-specific overrides configured.')
    expect(screen.getByRole('heading', { name: 'Season 108' })).toBeTruthy()
    expect(screen.getByText(/historical default/i)).toBeTruthy()
  })
  it.each(['missing', 'broken'] as const)(
    'never substitutes an invented sequence for a %s lineup',
    async (scenario) => {
      app.lookup.mockImplementation(() => {
        if (scenario === 'broken') throw Error('example')
        return null
      })
      render(await page('96'))
      await screen.findByText('No guild-specific overrides configured.')
      expect(
        screen.getByText(
          /No recorded stage sequence|could not read the stage sequence/i
        )
      ).toBeTruthy()
      expect(screen.queryByRole('list', { name: 'First pass' })).toBeNull()
      expect(app.lookup).toHaveBeenCalledTimes(1)
    }
  )
  it('keeps the guild list available when the latest season is unavailable', async () => {
    app.latest.mockResolvedValue(null)
    render(await page())
    await screen.findByText('No guild-specific overrides configured.')
    expect(screen.getByText(/could not determine the season/i)).toBeTruthy()
    expect(app.lookup).not.toHaveBeenCalled()
  })
})
