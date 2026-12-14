import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SectionFallback } from '@/app/components/error/SectionFallback'
import { GlobalFallback } from '@/app/components/error/GlobalFallback'

describe('Failure actions', () => {
  it('keeps retry local to a section and prints a short reference for support', () => {
    const reset = vi.fn()
    const reload = vi.fn()
    const home = vi.fn()
    render(
      <SectionFallback
        retry={reset}
        reference="example-code"
        reload={reload}
        home={home}
      />
    )
    expect(screen.getByText('example-code')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reload).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Go home' }))
    expect(home).toHaveBeenCalledTimes(1)
  })
  it('keeps error information out of the normal view and only shows diagnostic output when enabled', () => {
    const error = Object.assign(new Error('Diagnostic example'), {
      code: 'SESSION_EXPIRED'
    })
    const { rerender } = render(
      <SectionFallback retry={vi.fn()} error={error} />
    )
    expect(screen.queryByText('Diagnostic example')).toBeNull()
    expect(screen.getByText(/session expired/i)).toBeTruthy()
    rerender(<SectionFallback retry={vi.fn()} error={error} showDetails />)
    fireEvent.click(screen.getByText('Technical details'))
    expect(screen.getByText('Diagnostic example')).toBeTruthy()
  })
  it('keeps a way home when the initial app layout cannot render', () => {
    const reset = vi.fn()
    render(<GlobalFallback retry={reset} reference="example-id" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'The app could not start'
    )
    expect(screen.getByText('example-id')).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Go home' })
        .closest('form')
        ?.getAttribute('action')
    ).toBe('/')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reset).toHaveBeenCalledTimes(1)
  })
})
