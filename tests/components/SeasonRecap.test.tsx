import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeasonRecap } from '@/app/components/season-recap/SeasonRecap'
import { usageBoard } from '@/app/components/season-recap/raid-boards'

vi.mock('@/app/hooks/useMemberLabels', () => ({
  useMemberLabels: () => ({ labelFor: (n: string) => n })
}))
vi.mock('@/app/lib/hooks/useGuildDisplayLabel', () => ({
  useGuildDisplayLabel: () => 'Starforge'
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
  it('generates only when opened, and applies name masking to both copies', async () => {
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined)
    const png = new Blob(['png'], { type: 'image/png' })
    poster.mockResolvedValue(png)
    const build = vi.fn(board)
    render(<SeasonRecap build={build} />)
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
    render(<SeasonRecap build={board} />)
    fireEvent.click(button('Share recap'))
    await screen.findByText(/image unavailable/i)
    expect(button('Copy image')).toBeDisabled()
    fireEvent.click(button('Copy text'))
    const text = await screen.findByRole('textbox')
    expect((text as HTMLTextAreaElement).value).toContain('FixtureMemberNine')
  })
})
