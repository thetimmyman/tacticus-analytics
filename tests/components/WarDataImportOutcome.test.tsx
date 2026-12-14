import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import WarDataImport from '@/app/(dashboard)/wars/_components/WarDataImport'

/** The paste clears only when the response is ok and `success === true`. */
describe('WarDataImport outcome handling', () => {
  const pastedJson = JSON.stringify({
    wars: [
      {
        war_id: 'war-1',
        opponent_guild_name: 'Enemy Guild',
        war_status: 'completed'
      }
    ]
  })

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function pasteAndGetTextarea() {
    render(<WarDataImport guildCode="TESTGUILD" userRole="leader" />)
    const textarea = screen.getByPlaceholderText(
      /war_id/
    ) as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: pastedJson } })
    return textarea
  }

  it('keeps the pasted text when the server reports 200 success:false', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: false,
          message: '1 row(s) failed and were not imported.',
          counts: { wars: 0, zones: 0, attempts: 0, participation: 0 }
        })
    })

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() =>
      expect(screen.getByText(/row\(s\) failed/i)).toBeInTheDocument()
    )
    expect(textarea.value).toBe(pastedJson)
  })

  it('keeps the pasted text when the server reports a non-2xx (502) failure', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 502,
      text: async () =>
        JSON.stringify({
          success: false,
          error:
            'Import failed — 1 row(s) could not be saved and nothing was imported.'
        })
    })

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() =>
      expect(screen.getByText(/could not be saved/i)).toBeInTheDocument()
    )
    expect(textarea.value).toBe(pastedJson)
  })

  // A Cloudflare 5xx replaces JSON with an HTML page.
  it('shows a controlled generic message — never raw HTML — for a real HTML 502 response, and retains the paste', async () => {
    const htmlBody =
      '<!DOCTYPE html><html><head><title>502</title></head><body>error code: 502</body></html>'
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response(htmlBody, {
        status: 502,
        headers: { 'content-type': 'text/html' }
      })
    )

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() =>
      expect(screen.getByText(/unreadable response/i)).toBeInTheDocument()
    )
    expect(document.body.innerHTML).not.toContain('<!DOCTYPE html>')
    expect(document.body.innerHTML).not.toContain('error code: 502')
    expect(textarea.value).toBe(pastedJson)
  })

  it('shows a controlled generic message for a real empty-body 502 response, and retains the paste', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response('', { status: 502 })
    )

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() =>
      expect(screen.getByText(/unreadable response/i)).toBeInTheDocument()
    )
    expect(textarea.value).toBe(pastedJson)
  })

  it('shows a controlled generic message for a real invalid-JSON 502 response, and retains the paste', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response('{not valid json', {
        status: 502,
        headers: { 'content-type': 'application/json' }
      })
    )

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() =>
      expect(screen.getByText(/unreadable response/i)).toBeInTheDocument()
    )
    expect(textarea.value).toBe(pastedJson)
  })

  it('clears the pasted text when the server reports 200 success:true', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message:
            'Imported 1 war(s), 0 zone(s), 0 attempt(s), 0 participation record(s)',
          counts: { wars: 1, zones: 0, attempts: 0, participation: 0 }
        })
    })

    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))

    await waitFor(() => expect(textarea.value).toBe(''))
  })

  it('keeps the original data when a nominal success lacks confirmation', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ message: 'Unconfirmed' })
    )
    const textarea = pasteAndGetTextarea()
    fireEvent.click(screen.getByRole('button', { name: /Import Data/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/confirm/i)
    expect(textarea.value).toBe(pastedJson)
  })
  it('blocks malformed records and names the offending field', () => {
    const area = pasteAndGetTextarea()
    fireEvent.change(area, {
      target: {
        value: JSON.stringify({
          wars: [{ war_id: 'example', war_status: 'completed' }]
        })
      }
    })
    expect(screen.getByRole('alert')).toHaveTextContent(/opponent_guild_name/)
    expect(screen.getByRole('button', { name: /Import Data/ })).toBeDisabled()
  })
  it('never lets an older file finish over a newer paste', async () => {
    render(<WarDataImport guildCode="TESTGUILD" userRole="officer" />)
    const input = screen.getByLabelText('War report file')
    let finish!: (value: string) => void
    const slow = new Promise<string>((res) => {
      finish = res
    })
    fireEvent.change(input, {
      target: { files: [{ name: 'example.json', size: 100, text: () => slow }] }
    })
    expect(screen.getByRole('status')).toBeInTheDocument()
    const area = screen.getByPlaceholderText(/war_id/)
    fireEvent.change(area, { target: { value: pastedJson } })
    finish('{bad')
    await waitFor(() => expect(screen.getByText('Enemy Guild')).toBeVisible())
    expect(screen.getByRole('button', { name: /Import Data/ })).toBeEnabled()
    expect(area).toHaveValue(pastedJson)
  })
  it('disables the old preview after an invalid replacement and allows recovery', async () => {
    const area = pasteAndGetTextarea()
    const input = screen.getByLabelText('War report file')
    fireEvent.change(input, {
      target: { files: [new File(['{}'], 'wrong.txt')] }
    })
    expect(screen.getByRole('button', { name: /Import Data/ })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(/\.json/)
    expect(area).toHaveValue(pastedJson)
    fireEvent.click(screen.getByRole('button', { name: 'Keep previous input' }))
    expect(screen.getByRole('button', { name: /Import Data/ })).toBeEnabled()
  })
})
