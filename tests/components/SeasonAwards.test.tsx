import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { PlayerPoints } from '@tacticus/app-core/votlw.types'
import { SeasonAwards } from '@/app/components/votlw/SeasonAwards'
import type { VOTLWData } from '@/app/components/votlw/hooks/useVOTLWData'
import Settings from '@/app/components/votlw/VOTLWGuildSettingsPanel'
import Leaderboard from '@/app/components/votlw/VOTLWLeaderboard'

vi.mock('@/app/components/ui/PlayerLink', () => ({
  PlayerLink: ({
    playerName,
    season,
    guild
  }: {
    playerName: string
    season?: string
    guild?: string
  }) => <span data-context={[guild, season].join('/')}>{playerName}</span>
}))
beforeEach(() => window.history.replaceState(null, '', '/votlw?season=116'))
afterEach(() => vi.restoreAllMocks())
const roster: PlayerPoints[] = Array.from({ length: 12 }, (_, i) => ({
  displayName: 'Example ' + (i + 1),
  totalPoints: i === 0 ? 3.5 : i === 1 ? 3 : 1,
  avgDamagePerHit: 88000,
  tokenCount: 22 - i,
  sweeps: 1,
  oneShots: 0,
  bombsUsed: 2,
  crashes: 0,
  awards: {
    goldMedals: i < 2 ? 1 : 0,
    silverMedals: 0,
    bronzeMedals: i < 2 ? 0 : 1,
    mostDamageAwards: 0,
    sideBossWins: 0,
    biggestHitAwards: 0,
    topKiller: false,
    bestBomber: i === 0
  },
  breakdown:
    i === 0 ? ['M3 Gold (3pts)', 'Best Bomber (0.5pts)'] : ['L1 Gold (3pts)']
}))
const data: VOTLWData = {
  playerPoints: roster,
  setWinners: [],
  seasonAwards: null,
  offenderThreshold: 4,
  abuserThreshold: 6,
  applyTokenOffenderFiltering: true,
  guildLabel: 'Example Guild',
  ended: false,
  improvementUnavailable: false,
  missingUsage: false,
  attempts: 18
}
const props = {
  record: data,
  guild: 'EXAMPLE',
  season: '116',
  refreshAction: vi.fn()
}
const button = (name: string) => screen.getByRole('button', { name })
describe('Season awards', () => {
  it('keeps partial points, explains the margin and exposes the selected season in a breakdown', async () => {
    render(<SeasonAwards {...props} />)
    expect(screen.getByText('Ahead by 0.5 points')).toBeInTheDocument()
    expect(screen.getByText('Season leader')).toBeInTheDocument()
    fireEvent.click(button('Score for Example 1 · 3.5 points'))
    const dialog = await screen.findByRole('dialog', {
      name: 'Score breakdown'
    })
    expect(dialog).toHaveTextContent('3.5 points')
    expect(dialog).toHaveTextContent('M3 Gold')
    expect(dialog).toHaveTextContent('Best Bomber')
    expect(within(dialog).getByText('Example 1')).toHaveAttribute(
      'data-context',
      'EXAMPLE/116'
    )
  })
  it('uses the official rank while searching and returns a match beyond the initial group', () => {
    render(<Leaderboard playerPoints={roster} />)
    fireEvent.click(screen.getByRole('button', { name: /Show Full Rankings/ }))
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'Example 11' }
    })
    expect(screen.getAllByText('Example 11').length).toBeGreaterThan(0)
    expect(screen.getAllByText('#11').length).toBeGreaterThan(0)
    expect(screen.queryByText('#1')).toBeNull()
  })
  it('shows unavailable calendar data without labeling a result final and retries without losing a valid result', () => {
    const refresh = vi.fn()
    render(
      <SeasonAwards
        {...props}
        record={{ ...data, ended: null }}
        refreshAction={refresh}
        failed
      />
    )
    expect(screen.getByText(/Season end unknown/i)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/last available/i)
    expect(screen.getByText('Season leader')).toBeInTheDocument()
    fireEvent.click(button('Refresh awards'))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('supports keyboard views and history while retaining season context', async () => {
    render(<SeasonAwards {...props} />)
    const tab = screen.getByRole('tab', { name: 'Standings' })
    fireEvent.keyDown(tab, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Stages' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(location.hash).toBe('#stages')
    expect(location.search).toBe('?season=116')
    expect(await screen.findByText('Champion Stats')).toBeInTheDocument()
  })
  it('keeps empty seasons separate from missing results', () => {
    const { rerender } = render(
      <SeasonAwards
        {...props}
        record={{ ...data, attempts: 0, playerPoints: [] }}
      />
    )
    expect(screen.getByText('No scores yet')).toBeInTheDocument()
    rerender(<SeasonAwards {...props} record={undefined} failed />)
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t load/i)
    expect(screen.queryByText('No scores yet')).toBeNull()
  })
})
const options = {
  guildCode: 'EXAMPLE',
  userRole: 'officer' as const,
  initialApplyTokenOffenderFiltering: false,
  initialOffenderThreshold: 4,
  initialAbuserThreshold: 5
}
describe('Season eligibility controls', () => {
  it('validates both cutoffs and protects the draft through a retry', async () => {
    const save = vi
      .fn()
      .mockResolvedValueOnce({ success: false, error: 'unavailable' })
      .mockResolvedValueOnce({ success: true })
    const refresh = vi.fn()
    render(
      <Settings {...options} saveAction={save} onSettingsSaved={refresh} />
    )
    fireEvent.click(screen.getByText('Award settings'))
    const primary = screen.getByLabelText('Offender threshold')
    fireEvent.change(primary, { target: { value: '' } })
    expect(button('Save settings')).toBeDisabled()
    fireEvent.change(primary, { target: { value: '6' } })
    expect(button('Save settings')).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Abuser threshold'), {
      target: { value: '7' }
    })
    fireEvent.click(button('Save settings'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /couldn’t confirm/i
    )
    expect(primary).toHaveValue(6)
    fireEvent.click(button('Save settings'))
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument()
    expect(save).toHaveBeenLastCalledWith({
      guildCode: 'EXAMPLE',
      tokenOffenderThreshold: 6,
      tokenAbuserThreshold: 7,
      applyTokenOffenderFiltering: false,
      expected: {
        tokenOffenderThreshold: 4,
        tokenAbuserThreshold: 5,
        applyTokenOffenderFiltering: false
      }
    })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(button('Save settings')).toBeDisabled()
  })
  it('protects a draft across a refresh and lets the officer choose the latest settings', () => {
    const save = vi.fn()
    const { rerender } = render(<Settings {...options} saveAction={save} />)
    fireEvent.click(screen.getByText('Award settings'))
    const primary = screen.getByLabelText('Offender threshold')
    fireEvent.change(primary, { target: { value: '3' } })
    rerender(
      <Settings {...options} initialOffenderThreshold={2} saveAction={save} />
    )
    expect(primary).toHaveValue(3)
    expect(button('Save settings')).toBeDisabled()
    fireEvent.click(button('Use latest settings'))
    expect(primary).toHaveValue(2)
    expect(save).not.toHaveBeenCalled()
  })
  it('keeps changes out of the member view', () => {
    const { container } = render(
      <Settings {...options} userRole="member" saveAction={vi.fn()} />
    )
    expect(container).toBeEmptyDOMElement()
  })
})
