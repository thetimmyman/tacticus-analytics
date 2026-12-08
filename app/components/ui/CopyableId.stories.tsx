import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect } from 'react'
import { CopyableId, Panel } from '@tacticus/ui-kit'

/**
 * Copyable id control with invented values. The clipboard is replaced per story so
 * success and failure render deterministically. Render at 390px and 1440px in a
 * dark and a light theme; press the button, then Tab to it and press Enter.
 */

const meta: Meta = {
  title: 'UI/Copyable id',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const PLAYER_ID = '5b1f3c2e-8a4d-4e7b-9c60-0d2e7a91f4a8'

function useClipboard(fail: boolean) {
  useEffect(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () =>
          fail
            ? Promise.reject(new Error('blocked'))
            : Promise.resolve(undefined)
      }
    })
  }, [fail])
}

function Frame({ fail = false }: { fail?: boolean }) {
  useClipboard(fail)
  return (
    <div className="mx-auto max-w-3xl space-y-3 p-4">
      <Panel title="Player ID" meta="Shown on your profile">
        <CopyableId value={PLAYER_ID} label="player ID" />
      </Panel>
      <Panel title="Invite code" meta="Valid for 72 hours">
        <CopyableId value="EXMPL-4821" label="invite code" maxChars={32} />
      </Panel>
    </div>
  )
}

export const Idle: Story = { render: () => <Frame /> }
export const CopyFails: Story = { render: () => <Frame fail /> }
