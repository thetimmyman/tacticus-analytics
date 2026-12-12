import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  RadixDialog,
  RadixDialogClose,
  RadixDialogContent,
  RadixDialogDescription,
  RadixDialogFooter,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogTrigger
} from '@tacticus/ui-kit/radix-dialog'
import { ConfirmDialog } from './ConfirmDialog'

/**
 * Visual qualification fixtures for the shared confirmation dialog in each
 * tone. It reads the theme's own tokens, so render it in every theme. Names
 * and values are invented. The preview wraps stories in the public theme
 * wrapper, which re-declares accent and text colours without the theme's
 * overrides; the signed-in app does not, so clear that wrapper's inline style
 * before measuring a theme that has overrides.
 */
const meta: Meta<typeof ConfirmDialog> = {
  title: 'UI/Confirm dialog',
  component: ConfirmDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    title: 'Remove example key?',
    description: 'Anything still using this example key will stop working.',
    confirmLabel: 'Remove key',
    cancelLabel: 'Keep key',
    onCancel: () => {},
    onConfirm: () => {}
  }
}

export default meta

type Story = StoryObj<typeof ConfirmDialog>

export const Default: Story = { args: { tone: 'default' } }
export const Warning: Story = { args: { tone: 'warning' } }
export const Danger: Story = { args: { tone: 'danger' } }
export const DangerBusy: Story = { args: { tone: 'danger', busy: true } }

export const LongContent: Story = {
  render: () => (
    <div className="p-4">
      <RadixDialog>
        <RadixDialogTrigger className="btn-wh40k">
          Review changes
        </RadixDialogTrigger>
        <RadixDialogContent>
          <RadixDialogHeader>
            <RadixDialogTitle>
              Review changes for Example Vanguard with a long guild name
            </RadixDialogTitle>
            <RadixDialogDescription>
              Check the members included in this example.
            </RadixDialogDescription>
          </RadixDialogHeader>
          <ul className="divide-y divide-(--card-border)">
            {Array.from({ length: 16 }, (_, index) => (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span>Example member {index + 1}</span>
                <span className="text-secondary-wh40k">
                  {index % 2 === 0 ? 'Ready' : 'Awaiting review'}
                </span>
              </li>
            ))}
          </ul>
          <RadixDialogFooter>
            <RadixDialogClose className="min-h-11 rounded-lg border border-(--card-border) px-3 text-sm">
              Back to members
            </RadixDialogClose>
          </RadixDialogFooter>
        </RadixDialogContent>
      </RadixDialog>
    </div>
  )
}
