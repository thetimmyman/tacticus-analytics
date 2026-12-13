import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  RecapPreview,
  SeasonRecap
} from '@/app/components/season-recap/SeasonRecap'
import { raidReport, type RaidHit } from '@/app/components/season-recap/raid'
import {
  seasonBoard,
  usageBoard
} from '@/app/components/season-recap/raid-boards'

vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (n: string) => n })
}))
vi.mock('@/app/lib/hooks/useGuildDisplayLabel', () => ({
  useGuildDisplayLabel: () => 'Starforge'
}))
const getStyle = vi.hoisted(() =>
  vi.fn((code: string) => ({
    style: {
      primary: code === 'SKY' ? '#00beef' : '#bb0066',
      accent: '#ffc523',
      logo: code === 'SKY' ? '/sample-logo.png' : undefined
    },
    loading: false
  }))
)
vi.mock('@/app/components/season-recap/useGuildStyle', () => ({
  useGuildStyle: getStyle
}))
const poster = vi.hoisted(() => vi.fn())
vi.mock('@/app/components/season-recap/render', () => ({
  renderPoster: poster
}))

const board = () =>
  usageBoard(
    'Starforge',
    '42',
    [],
    [
      {
        userId: 'opaque',
        displayName: 'FixtureMemberNine',
        totalTokens: 27,
        bossTokens: 23,
        primeTokens: 4
      }
    ]
  )
const button = (name: string) => screen.getByRole('button', { name })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  poster.mockReset()
})

describe('Season recap sharing', () => {
  it('keeps the zoomed preview in place without exposing a previous crest', async () => {
    let finish!: (file: Blob) => void
    const pending = new Promise<Blob>((resolve) => {
      finish = resolve
    })
    poster.mockResolvedValueOnce(new Blob()).mockReturnValueOnce(pending)
    render(<SeasonRecap guildCode="SKY" build={board} />)
    fireEvent.click(button('Share recap'))
    const first = await screen.findByRole('img')
    Object.defineProperties(first, {
      naturalWidth: { value: 1800 },
      naturalHeight: { value: 1350 }
    })
    fireEvent.load(first)
    fireEvent.click(button('Zoom in'))
    fireEvent.click(screen.getByText('Guild style'))
    fireEvent.click(button('Winged shield'))

    const preview = screen.getByRole('region', { name: 'Image preview' })
    expect(preview).toHaveAttribute('aria-busy', 'true')
    expect(preview.firstElementChild).toHaveStyle({
      aspectRatio: '1800 / 1350',
      width: '1200px'
    })
    expect(screen.queryByRole('img')).toBeNull()
    expect(button('Fit width')).toBeDisabled()
    expect(button('Copy image')).toBeDisabled()
    expect(button('Save PNG')).toBeDisabled()
    expect(button('Copy text')).toBeEnabled()

    finish(new Blob())
    expect(await screen.findByRole('img')).not.toBe(first)
    expect(preview).toHaveAttribute('aria-busy', 'false')
    expect(button('Fit width')).toBeEnabled()
    expect(button('Copy image')).toBeEnabled()
    expect(button('Save PNG')).toBeEnabled()
  })

  it('starts with the guild logo and restores it after a temporary crest', async () => {
    poster.mockResolvedValue(new Blob())
    render(<SeasonRecap guildCode="SKY" build={board} />)
    fireEvent.click(button('Share recap'))
    await screen.findByRole('img')
    expect(poster.mock.calls.at(-1)?.[2].logo).toBe('/sample-logo.png')
    fireEvent.click(screen.getByText('Guild style'))
    expect(button('Logo only').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button('Winged shield'))
    await waitFor(() =>
      expect(poster.mock.calls.at(-1)?.[2].crestLayout).toBe('shield')
    )
    expect(button('Winged shield').getAttribute('aria-pressed')).toBe('true')
    const input = screen.getByLabelText('Change crest')
    const file = new File(['sample'], 'crest.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [file] } })
    await waitFor(() =>
      expect(poster.mock.calls.at(-1)?.[2].logo).toMatch(/^blob:/)
    )
    expect(poster.mock.calls.at(-1)?.[2].crestLayout).toBe('shield')
    fireEvent.click(button('Logo only'))
    await waitFor(() =>
      expect(poster.mock.calls.at(-1)?.[2].crestLayout).toBe('logo')
    )
    expect(poster.mock.calls.at(-1)?.[2].logo).toMatch(/^blob:/)
    fireEvent.click(button('Winged shield'))
    fireEvent.click(button('Reset'))
    await waitFor(() =>
      expect(poster.mock.calls.at(-1)?.[2].logo).toBe('/sample-logo.png')
    )
    expect(button('Logo only').getAttribute('aria-pressed')).toBe('true')
    expect(poster.mock.calls.at(-1)?.[2].crestLayout).toBeUndefined()
  })

  it('offers the layout choice once a guild without artwork has a crest', async () => {
    poster.mockResolvedValue(new Blob())
    render(<SeasonRecap guildCode="DUNE" build={board} />)
    fireEvent.click(button('Share recap'))
    await screen.findByRole('img')
    fireEvent.click(screen.getByText('Guild style'))
    expect(screen.queryByRole('group', { name: 'Crest layout' })).toBeNull()
    const file = new File(['sample'], 'crest.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose crest'), {
      target: { files: [file] }
    })
    expect(button('Logo only').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button('Reset'))
    expect(screen.queryByRole('group', { name: 'Crest layout' })).toBeNull()
  })

  it('generates only when opened, and applies name masking to both copies', async () => {
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined)
    const png = new Blob(['png'], { type: 'image/png' })
    poster.mockResolvedValue(png)
    const build = vi.fn(board)
    render(<SeasonRecap guildCode="SKY" build={build} />)
    expect(build).not.toHaveBeenCalled()
    fireEvent.click(button('Share recap'))
    await screen.findByRole('img')
    fireEvent.click(screen.getByLabelText('Hide names'))
    await waitFor(() =>
      expect(poster.mock.calls.at(-1)?.[0].board.rows[0].name).toBe('Member 1')
    )
    fireEvent.click(button('Copy text'))
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce())
    expect(writeText.mock.calls[0]![0]).toContain('Member 1')
    expect(writeText.mock.calls[0]![0]).not.toContain('FixtureMemberNine')
  })

  it('leaves copyable text available if PNG generation and clipboard access fail', async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('denied')
    )
    poster.mockRejectedValue(new Error('no canvas'))
    render(<SeasonRecap guildCode="SKY" build={board} />)
    fireEvent.click(button('Share recap'))
    await screen.findByText(/image unavailable/i)
    expect(button('Copy image')).toBeDisabled()
    fireEvent.click(button('Copy text'))
    const text = await screen.findByRole('textbox')
    expect((text as HTMLTextAreaElement).value).toContain('FixtureMemberNine')
  })
})

function strike(set: number, patch: Partial<RaidHit> = {}): RaidHit {
  return {
    userId: 'opaque',
    displayName: 'FixtureMemberNine',
    Name: 'Actus',
    damageType: 'Battle',
    damageDealt: 120,
    maxHp: 500,
    remainingHp: 300,
    heroDetails: null,
    startedOn: null,
    completedOn: null,
    rarity: 'Mythic',
    set,
    loopIndex: 0,
    encounterId: 0,
    ...patch
  }
}
it('opens the full boss season first, scopes to a single encounter and resets the pass on a different boss', async () => {
  const data = raidReport(
    [
      strike(1, { Name: 'BelisariusRW' }),
      strike(1, { encounterId: 1 }),
      strike(0, { loopIndex: null, rarity: 'Epic' })
    ],
    ['M2']
  )
  const summary = seasonBoard('Starforge', '42', data)
  poster.mockResolvedValue(new Blob())
  render(
    <RecapPreview
      guildCode="SKY"
      board={summary}
      raid={{ season: '42', data }}
    />
  )
  fireEvent.click(button('Bosses'))
  expect(screen.getByLabelText('Boss loop')).toHaveDisplayValue(
    'Overall season'
  )
  fireEvent.click(button('Preview text'))
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain(
    'E1'
  )
  fireEvent.change(screen.getByLabelText('Boss loop'), {
    target: { value: '1' }
  })
  await screen.findByRole('img', { name: /Loop 1 bosses/ })
  fireEvent.click(button('Single boss'))
  expect(screen.getByLabelText('Boss period')).toHaveDisplayValue(
    'Overall season'
  )
  fireEvent.change(screen.getByLabelText('Boss period'), {
    target: { value: '1' }
  })
  await screen.findByRole('img', { name: /Belisarius Cawl.*Season 42.*Loop 1/ })
  fireEvent.click(screen.getByLabelText('Hide names'))
  fireEvent.change(screen.getByLabelText('Raid boss'), {
    target: { value: 'M2:1' }
  })
  expect(screen.getByLabelText('Boss period')).toHaveDisplayValue(
    'Overall season'
  )
  fireEvent.click(button('Preview text'))
  const value = (screen.getByRole('textbox') as HTMLTextAreaElement).value
  expect(value).toMatch(/Actus.*Side 1.*Overall season/)
  expect(value).toContain('Member 1')
  expect(value).not.toMatch(/FixtureMemberNine|Belisarius/)
  fireEvent.change(screen.getByLabelText('Raid boss'), {
    target: { value: 'E1:0' }
  })
  await screen.findByRole('img', { name: /Season 42.*E1.*Overall season/ })
})

it('keeps both boss exports before the repeating loop and isolates preview overrides by guild', async () => {
  const data = raidReport([strike(0, { loopIndex: null, rarity: 'Epic' })], [])
  poster.mockResolvedValue(new Blob())
  const ui = (code: string) => (
    <RecapPreview
      guildCode={code}
      board={seasonBoard('Starforge', '42', data)}
      raid={{ season: '42', data }}
    />
  )
  const { rerender } = render(ui('SKY'))
  expect(screen.queryByRole('button', { name: 'Loops' })).toBeNull()
  fireEvent.click(button('Bosses'))
  await screen.findByRole('img', { name: /Overall season/ })
  fireEvent.click(button('Single boss'))
  fireEvent.change(screen.getByLabelText('Guild primary color'), {
    target: { value: '#551199' }
  })
  await waitFor(() =>
    expect(poster.mock.calls.at(-1)?.[2].primary).toBe('#551199')
  )
  rerender(ui('OAK'))
  await waitFor(() =>
    expect(poster.mock.calls.at(-1)?.[2].primary).toBe('#bb0066')
  )
})
