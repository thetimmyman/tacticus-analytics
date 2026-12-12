import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { RaidPreview } from '@/app/components/homepage/RaidPreview'

it('lets visitors compare sample bosses without mixing the selected figures', async () => {
  const keyboard = userEvent.setup()
  render(<RaidPreview />)
  const report = within(
    screen.getByRole('region', { name: 'Sample raid report' })
  )
  const magnus = report.getByRole('radio', { name: 'Magnus' })
  expect(magnus).toBeChecked()
  expect(report.getByText('9.60M')).toBeVisible()
  expect(report.getByText('400k')).toBeVisible()
  await keyboard.tab()
  await keyboard.keyboard('{ArrowRight}')
  expect(report.getByRole('radio', { name: 'Mortarion' })).toBeChecked()
  expect(report.getByText('8.10M')).toBeVisible()
  expect(report.getByText('300k')).toBeVisible()
  expect(report.queryByText('9.60M')).toBeNull()
  await keyboard.click(report.getByRole('radio', { name: 'Ghazghkull' }))
  expect(report.getByText('12.60M')).toBeVisible()
  expect(report.getByText('450k')).toBeVisible()
})
