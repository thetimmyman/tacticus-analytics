import { beforeEach, it, vi, expect } from 'vitest'
import GuildThemePage from '@/app/(dashboard)/guild-management/theme/page'

const { role, redirect } = vi.hoisted(() => ({
  role: vi.fn(),
  redirect: vi.fn(() => {
    throw Error('redirect')
  })
}))
vi.mock('@/app/lib/auth', () => ({ requireRole: role }))
vi.mock('next/navigation', () => ({ redirect }))
beforeEach(() => vi.clearAllMocks())
it('keeps the role check and sends old guild theme bookmarks to the identity settings', async () => {
  role.mockResolvedValueOnce({})
  await expect(GuildThemePage()).rejects.toThrow('redirect')
  expect(role).toHaveBeenCalledWith('officer')
  expect(redirect).toHaveBeenCalledWith('/guild-settings?from=theme')
})
it('does not bypass the role check for bookmarks', async () => {
  role.mockRejectedValueOnce(Error('unauthorized'))
  await expect(GuildThemePage()).rejects.toThrow('unauthorized')
  expect(redirect).not.toHaveBeenCalled()
})
