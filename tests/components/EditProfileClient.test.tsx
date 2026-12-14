import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within
} from '@testing-library/react'
import { getAvailableThemes } from '@/app/lib/theme-system'
import EditProfileClient from '@/app/(dashboard)/profile/edit/EditProfileClient'

const mock = vi.hoisted(() => {
  const select = vi.fn()
  const chain = { eq: vi.fn(() => chain), select }
  const update = vi.fn(() => chain)
  const from = vi.fn(() => ({ update }))
  return {
    router: { push: vi.fn(), refresh: vi.fn() },
    select,
    eq: chain.eq,
    update,
    from,
    preview: vi.fn(),
    apply: vi.fn(),
    setTheme: vi.fn()
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => mock.router }))
vi.mock('@/app/lib/utils/feature-flags', () => ({
  featureFlags: { discordAuth: true }
}))
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({ from: mock.from })
}))
vi.mock('@/app/components/ThemeProvider', () => ({
  useTheme: () => ({
    activeThemeChoice: 'dark',
    defaultThemeCode: 'EXAMPLE',
    previewTheme: mock.preview,
    applySavedTheme: mock.apply,
    setTheme: mock.setTheme,
    availableThemes: getAvailableThemes()
  })
}))

const profile = {
  player_id: 'example-player',
  guild_code: 'EXAMPLE',
  display_name: 'Example member',
  timezone: 'Pacific/Chatham',
  discord_username: 'Example',
  theme_preference: 'light',
  primary_team: 'Mechanical',
  secondary_team: 'Multi-hit',
  tertiary_team: 'Prior team',
  tacticus_share_url: 'https://example.invalid/share',
  avatar_url: '/images/portraits/ultraInceptorSgt.webp'
}
const start = (linked = false) =>
  render(
    <EditProfileClient
      userId="example-user"
      hasDiscordLinked={linked}
      initialProfile={profile}
      teamOptions={['Mechanical', 'Multi-hit', 'Psyker']}
    />
  )
const button = (name: string) => screen.getByRole('button', { name })
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('profile editor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'hosted')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('previews in a draft, persists once and checks the current player before leaving', async () => {
    mock.select.mockResolvedValueOnce({
      data: [{ theme_preference: 'IW' }],
      error: null
    })
    start()
    expect(screen.getByLabelText('Theme')).toHaveValue('dark')
    expect(screen.getByLabelText('Time zone')).toHaveValue('Pacific/Chatham')
    change('Theme', 'IW')
    expect(mock.preview).toHaveBeenCalledWith('IW')
    expect(mock.update).not.toHaveBeenCalled()
    expect(mock.setTheme).not.toHaveBeenCalled()
    fireEvent.click(button('Save changes'))
    await waitFor(() => expect(mock.apply).toHaveBeenCalledWith('IW'))
    expect(mock.update).toHaveBeenCalledTimes(1)
    expect(mock.update).toHaveBeenCalledWith({ theme_preference: 'IW' })
    expect(mock.eq).toHaveBeenCalledWith('user_id', 'example-user')
    expect(mock.eq).toHaveBeenCalledWith('player_id', 'example-player')
    expect(mock.eq).toHaveBeenCalledWith('is_current', true)
    expect(mock.router.push).toHaveBeenCalledWith('/profile')
  })
  it('keeps an unsaved draft on a missing row and retries the same clear', async () => {
    mock.select
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [{ tacticus_share_url: null }],
        error: null
      })
    start(true)
    expect(
      screen.getByRole('link', { name: /Manage Discord/ })
    ).toHaveAttribute('href', '/profile#connected-accounts')
    change('Tacticus share URL', '')
    fireEvent.click(button('Save changes'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /could not confirm/i
    )
    expect(mock.router.push).not.toHaveBeenCalled()
    fireEvent.click(button('Save changes'))
    await waitFor(() => expect(mock.router.push).toHaveBeenCalled())
    expect(mock.update).toHaveBeenLastCalledWith({ tacticus_share_url: null })
  })
  it('restores the committed palette on discard and preserves a draft on cancel', async () => {
    start()
    change('Theme', 'IW')
    fireEvent.click(button('Cancel'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Keep editing' })
    )
    expect(screen.getByLabelText('Theme')).toHaveValue('IW')
    fireEvent.click(button('Cancel'))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard changes'
      })
    )
    expect(mock.preview).toHaveBeenLastCalledWith(null)
    expect(mock.router.push).toHaveBeenCalledWith('/profile')
    expect(mock.update).not.toHaveBeenCalled()
  })
  it('invalidates an unusable share link before an update', async () => {
    start()
    change('Tacticus share URL', 'not a link')
    fireEvent.click(button('Save changes'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/http/i)
    expect(screen.getByLabelText('Tacticus share URL')).toHaveFocus()
    expect(mock.update).not.toHaveBeenCalled()
  })

  it('preserves a stored connection when preferences are dirty and keeps ID changes separate', () => {
    start()
    change('Discord username', 'New alias')
    expect(button('Change player ID')).toBeDisabled()
    expect(mock.update).not.toHaveBeenCalled()
  })
  it('reviews a move separately, distinguishes partial success and clears the proof', async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          apiKeyStored: false,
          playerId: 'target-example'
        }),
        { status: 200 }
      )
    )
    vi.stubGlobal('fetch', request)
    start()
    fireEvent.click(button('Change player ID'))
    const dialog = await screen.findByRole('dialog')
    change('New player ID', ' target-example ')
    change('New account API key', ' example-only ')
    expect(screen.getByLabelText('New account API key')).toHaveAttribute(
      'type',
      'password'
    )
    fireEvent.click(button('Review change'))
    expect(request).not.toHaveBeenCalled()
    expect(dialog).not.toHaveTextContent('example-only')
    expect(screen.queryByLabelText('New account API key')).toBeNull()
    fireEvent.click(button('Confirm change'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /key was not saved/i
    )
    expect(request).toHaveBeenCalledWith(
      '/api/profile/change-player-id',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          newPlayerId: 'target-example',
          apiKey: 'example-only'
        })
      })
    )
    expect(request).toHaveBeenCalledTimes(1)
    expect(mock.update).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Confirm change' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Add API key' })).toHaveAttribute(
      'href',
      '/profile#api-key'
    )
  })
  it('keeps the local workspace on native key management only', () => {
    vi.stubEnv('NEXT_PUBLIC_RUNTIME_PROFILE', 'desktop')
    start(true)
    expect(screen.getByLabelText('Discord display alias')).toBeEnabled()
    expect(screen.getByText('Tacticus API access')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Change player ID' })
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Link API key' })).toBeNull()
  })

  it('preserves an earlier team on an unrelated write, and restores preferences after a reset', async () => {
    mock.select.mockResolvedValueOnce({
      data: [{ timezone: 'UTC' }],
      error: null
    })
    start()
    const team = (name: string) => screen.getByRole('combobox', { name })
    expect(team('Tertiary team')).toHaveValue('Prior team')
    expect(button('Move tertiary team up')).toBeDisabled()
    fireEvent.click(button('Move secondary team up'))
    expect(team('Primary team')).toHaveValue('Multi-hit')
    expect(team('Secondary team')).toHaveValue('Mechanical')
    fireEvent.click(button('Reset teams'))
    expect(team('Primary team')).toHaveValue('Mechanical')
    change('Time zone', 'UTC')
    fireEvent.click(button('Save changes'))
    await waitFor(() => expect(mock.router.push).toHaveBeenCalled())
    expect(mock.update).toHaveBeenCalledWith({ timezone: 'UTC' })
  })

  it('never applies an unconfirmed theme or saves an unavailable team', async () => {
    mock.select.mockResolvedValueOnce({
      data: null,
      error: { message: 'Example failure' }
    })
    render(
      <EditProfileClient
        userId="example-user"
        hasDiscordLinked={false}
        initialProfile={profile}
        teamOptions={[]}
        teamsUnavailable
      />
    )
    expect(button('Retry teams')).toBeEnabled()
    expect(
      screen.getByRole('combobox', { name: 'Primary team' })
    ).toBeDisabled()
    change('Theme', 'IW')
    fireEvent.click(button('Save changes'))
    expect(await screen.findByText(/could not confirm/i)).toBeTruthy()
    expect(mock.apply).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Theme')).toHaveValue('IW')
    fireEvent.click(button('Undo preview'))
    expect(mock.preview).toHaveBeenLastCalledWith(null)
    expect(button('Save changes')).toBeDisabled()
    expect(mock.update).toHaveBeenCalledWith({ theme_preference: 'IW' })
  })
})
