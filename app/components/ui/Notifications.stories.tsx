import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { ToastProvider } from '@/app/providers/ToastProvider'
import { useToast } from '@/app/hooks/useToast'
import { Panel } from '@tacticus/ui-kit'
import {
  RadixDialog,
  RadixDialogTrigger,
  RadixDialogContent,
  RadixDialogTitle,
  RadixDialogDescription
} from '@tacticus/ui-kit/radix-dialog'

const meta: Meta = {
  title: 'UI/Notifications',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/home', query: { season: '112' } } }
  }
}
export default meta

const button =
  'min-h-11 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'
function Examples() {
  const { toast } = useToast()
  const [value, setValue] = useState('')
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold text-primary-wh40k">
        Notification examples
      </h1>
      <Panel title="Report updates" headingLevel={2}>
        <div className="flex flex-wrap gap-2">
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.success(
                'Changes saved',
                'Your guild settings are up to date.',
                0
              )
            }
          >
            Saved
          </button>
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.info('New result', 'The raid report is ready.', 0)
            }
          >
            Report ready
          </button>
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.warning(
                'Update delayed',
                'Recent battles may be missing.',
                0
              )
            }
          >
            Delayed
          </button>
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.error(
                'Failed to save',
                'Check your connection and try again.',
                0
              )
            }
          >
            Save failed
          </button>
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.info(
                'Check a linked character',
                'The entry ' +
                  'Example'.repeat(18) +
                  ' has no recent battles. Choose another character or a different season and try again.',
                0
              )
            }
          >
            Long text
          </button>
          <button
            className={button}
            type="button"
            onClick={() =>
              toast.success(
                'Details copied',
                'You can paste this summary into a message.',
                1600
              )
            }
          >
            Short timer
          </button>
          <RadixDialog>
            <RadixDialogTrigger className={button}>
              Open details
            </RadixDialogTrigger>
            <RadixDialogContent>
              <RadixDialogTitle>Raid details</RadixDialogTitle>
              <RadixDialogDescription>
                Review the latest report for your guild.
              </RadixDialogDescription>
              <button
                type="button"
                className={button}
                onClick={() =>
                  toast.info('Prepared report', 'Your summary is ready.', 1600)
                }
              >
                Prepare report
              </button>
            </RadixDialogContent>
          </RadixDialog>
        </div>
      </Panel>
      <label className="grid gap-1 text-sm text-primary-wh40k">
        Notes
        <input
          className="min-h-11 w-full rounded-lg border border-(--card-border) bg-(--card-bg) px-3"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      {Array.from({ length: 10 }, (_, i) => (
        <div
          key={i}
          className="flex items-center justify-between border-b border-(--card-border) py-2 text-sm text-primary-wh40k"
        >
          <span>{'Raid ' + (i + 1)}</span>
          <button
            type="button"
            className={button}
            onClick={() =>
              toast.success(
                'Raid ' + (i + 1) + ' saved',
                'Settings updated.',
                0
              )
            }
          >
            Save report {i + 1}
          </button>
        </div>
      ))}
    </div>
  )
}

export const Updates: StoryObj<typeof meta> = {
  render: () => (
    <ToastProvider>
      <ExampleShell role="member">
        <Examples />
      </ExampleShell>
    </ToastProvider>
  )
}
