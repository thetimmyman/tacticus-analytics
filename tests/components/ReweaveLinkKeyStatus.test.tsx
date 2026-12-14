import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReweaveLink } from '@/app/(dashboard)/profile/ReweaveLink'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() })
}))

describe('ReweaveLink key status', () => {
  it('shows Configured for a key Tacticus accepts', () => {
    render(<ReweaveLink hasKey keyValid lastVerified={null} />)
    expect(screen.getByText('Configured')).toBeInTheDocument()
  })

  it('tells the owner to replace a key Tacticus rejects', () => {
    render(<ReweaveLink hasKey keyValid={false} lastVerified={null} />)
    expect(screen.queryByText('Configured')).not.toBeInTheDocument()
    expect(screen.getByText('Rejected by Tacticus')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Replace API key' })
    ).toBeInTheDocument()
  })

  it('distinguishes a failed status check and offers a retry without inviting a second key', () => {
    render(
      <ReweaveLink
        hasKey={false}
        keyValid={false}
        lastVerified={null}
        unavailable
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Could not check')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(screen.queryByText('Not Configured')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Link API key' })
    ).not.toBeInTheDocument()
  })
  it('keeps the field masked and discards the local entry on cancel', async () => {
    const user = userEvent.setup()
    render(<ReweaveLink hasKey keyValid lastVerified={null} />)
    const button = screen.getByRole('button', { name: 'Replace API key' })
    await user.click(button)
    const field = screen.getByLabelText('Tacticus API key')
    expect(field).toHaveAttribute('type', 'password')
    expect(field).toHaveFocus()
    await user.type(field, 'example')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.getByRole('button', { name: 'Replace API key' })
    ).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Replace API key' }))
    expect(screen.getByLabelText('Tacticus API key')).toHaveValue('')
  })

  it('shows Not Configured without a key', () => {
    render(<ReweaveLink hasKey={false} keyValid={false} lastVerified={null} />)
    expect(screen.getByText('Not Configured')).toBeInTheDocument()
  })
})
