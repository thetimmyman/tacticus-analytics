import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ThemeProvider } from '@/app/components/ThemeProvider'
import ThemePreviewPanel from '@/app/components/ThemePreviewPanel'
import { getAvailableThemes } from '@/app/lib/theme-system'

describe('theme gallery', () => {
  beforeEach(() => localStorage.clear())
  const start = () =>
    render(
      <ThemeProvider>
        <ThemePreviewPanel />
      </ThemeProvider>
    )
  const option = (name: RegExp) => screen.getByRole('radio', { name })
  it('offers every allowed palette and separates trying, cancelling and saving', async () => {
    start()
    expect(screen.getAllByRole('radio')).toHaveLength(
      getAvailableThemes().length
    )
    fireEvent.click(option(/Light Mode/))
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('light')
    )
    expect(localStorage.getItem('theme-override')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark')
    )
    fireEvent.click(option(/Light Mode/))
    fireEvent.click(await screen.findByRole('button', { name: /Apply theme/ }))
    expect(localStorage.getItem('theme-override')).toBe('"light"')
    expect(option(/Light Mode/)).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByRole('button', { name: /Apply theme/ })).toBeNull()
  })
  it('has a clear reset from empty search results', () => {
    start()
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'unmatched example' }
    })
    expect(screen.getByText(/no matching themes/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getAllByRole('radio')).toHaveLength(
      getAvailableThemes().length
    )
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })
  it('restores the active palette when leaving the library in a preview', async () => {
    const { rerender } = start()
    fireEvent.click(option(/Light Mode/))
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('light')
    )
    rerender(
      <ThemeProvider>
        <div>Overview</div>
      </ThemeProvider>
    )
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark')
    )
    expect(localStorage.getItem('theme-override')).toBeNull()
  })
})
