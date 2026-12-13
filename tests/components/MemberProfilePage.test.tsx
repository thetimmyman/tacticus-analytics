import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProfilePage from '@/app/(dashboard)/profile/[id]/page'

const fx = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  refresh: vi.fn(),
  label: vi.fn()
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('Missing profile')
  },
  useRouter: () => ({ refresh: fx.refresh })
}))
vi.mock('@/app/lib/db', () => ({
  db: async () => ({ rpc: fx.rpc, from: fx.from })
}))
vi.mock('@/app/lib/member-labels-server', () => ({ labelForMember: fx.label }))

const subject = '00000000-0000-4000-8000-000000000009'
const view = (id = subject) => ProfilePage({ params: Promise.resolve({ id }) })
const member = {
  display_name: 'Example member',
  guild_code: '00000000-0000-4000-8000-000000000008',
  cluster_code: 'EXAMPLE',
  role: 'Officer',
  last_sync_at: '2026-02-13T12:34:00+03:00',
  is_current: true
}

describe('member profile', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    fx.label.mockResolvedValue('Example member · Blue')
    fx.rpc.mockResolvedValue({ data: [member], error: null })
    const guild = {
      select: vi.fn(() => guild),
      eq: vi.fn(() => guild),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { display_name: 'Example guild' },
        error: null
      })
    }
    fx.from.mockReturnValue(guild)
  })
  it('displays only scoped member facts with a real sync time and readable labels', async () => {
    const { container } = render(await view())
    expect(fx.rpc).toHaveBeenCalledWith('get_scoped_player_profile', {
      p_user_id: subject
    })
    expect(
      screen.getByRole('heading', { name: 'Example member · Blue' })
    ).toBeTruthy()
    expect(screen.getByText('Officer')).toBeTruthy()
    expect(screen.getByText('Example guild')).toBeTruthy()
    expect(screen.getAllByText('EXAMPLE')).toHaveLength(1)
    expect(screen.getByText('Last sync')).toBeTruthy()
    expect(container.querySelector('time')).toHaveAttribute(
      'dateTime',
      member.last_sync_at
    )
    expect(container.querySelector('time')).toHaveTextContent('09:34 UTC')
    expect(container.innerHTML).not.toContain(subject)
    expect(container.innerHTML).not.toContain(member.guild_code)
    expect(container.textContent).not.toMatch(
      /member since|public profile|active/i
    )
  })
  it.each([null, 'invalid'])(
    'leaves an unknown sync time blank and ignores internal codes (%s)',
    async (last_sync_at) => {
      fx.rpc.mockResolvedValue({
        data: [{ ...member, cluster_code: null, last_sync_at, role: null }],
        error: null
      })
      fx.from.mockImplementation(() => {
        throw Error('Unavailable')
      })
      const { container } = render(await view())
      expect(container.querySelector('time')).toBeNull()
      expect(screen.getByText('No sync time available')).toBeTruthy()
      expect(screen.queryByText('Cluster')).toBeNull()
      expect(container.innerHTML).not.toContain(member.guild_code)
    }
  )
  it('uses the same unavailable state for an invalid link and an absent member', async () => {
    await expect(view('invalid')).rejects.toThrow('Missing profile')
    expect(fx.rpc).not.toHaveBeenCalled()
    fx.rpc.mockResolvedValue({ data: [], error: null })
    await expect(view()).rejects.toThrow('Missing profile')
    expect(fx.from).not.toHaveBeenCalled()
    expect(fx.label).not.toHaveBeenCalled()
  })
  it('lets a member retry a failed read with no row details', async () => {
    fx.rpc.mockResolvedValue({
      data: [member],
      error: { message: 'Example read failure' }
    })
    const { container } = render(await view())
    expect(container.textContent).not.toContain('Example read failure')
    expect(fx.from).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(fx.refresh).toHaveBeenCalledOnce()
  })
})
