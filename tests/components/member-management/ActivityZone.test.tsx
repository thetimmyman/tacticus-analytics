import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ActivityZone } from '@/app/(dashboard)/guild-management/members/components/ActivityZone'

const { update, filters, reply } = vi.hoisted(() => {
  const reply = vi.fn()
  const filters = {
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: reply
  }
  const update = vi.fn(() => filters)
  return { update, filters, reply }
})
vi.mock('@/app/lib/db/client', () => ({
  dbClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'example-user' } } }) },
    from: () => ({ update })
  })
}))

function Preview() {
  const [zone, setZone] = useState('UTC')
  return <ActivityZone value={zone} initial="UTC" change={setZone} />
}
describe('Time zone preview', () => {
  it('previews and reverts locally, then verifies the returned preference before announcing a save', async () => {
    render(<Preview />)
    const field = screen.getByRole('combobox', { name: 'Time zone' })
    const choose = () =>
      fireEvent.change(field, { target: { value: 'Asia/Kolkata' } })
    choose()
    expect(field).toHaveValue('Asia/Kolkata')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(field).toHaveValue('UTC')
    choose()
    expect(update).not.toHaveBeenCalled()
    reply
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({
        data: { timezone: 'Asia/Kolkata' },
        error: null
      })
    const save = screen.getByRole('button', { name: 'Save to profile' })
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save')
    expect(field).toHaveValue('Asia/Kolkata')
    expect(update).toHaveBeenCalledWith({ timezone: 'Asia/Kolkata' })
    expect(filters.eq).toHaveBeenCalledWith('user_id', 'example-user')
    expect(filters.eq).toHaveBeenCalledWith('is_current', true)
    fireEvent.click(save)
    expect(await screen.findByRole('status')).toHaveTextContent('saved')
    expect(
      screen.queryByRole('button', { name: 'Save to profile' })
    ).not.toBeInTheDocument()
  })
})
