import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { Input, Label, Panel } from '@tacticus/ui-kit'
import { AdminSections } from '@/app/(dashboard)/admin/feature-releases/AdminSections'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Admin workspace',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: {
        pathname: '/admin/feature-releases',
        query: { season: '112' }
      }
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

// Independent controls make it possible to check draft retention and history
// without loading a directory or running an admin request.
function Field({ label, id }: { label: string; id: string }) {
  const [text, setText] = useState('')
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        autoComplete="off"
        className="min-h-11 max-w-xl text-base sm:text-sm"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  )
}
function example(selfHosted: boolean, start: string): Story {
  return {
    beforeEach: () => {
      const href = window.location.href
      if (start) history.replaceState(history.state, '', '#' + start)
      return () => history.replaceState(history.state, '', href)
    },
    render: () => (
      <ExampleShell role="leader" appAdmin>
        <AdminSections
          selfHosted={selfHosted}
          panels={{
            users: (
              <Panel title="User directory" headingLevel={2}>
                <Field label="Find a user" id="sample-account" />
              </Panel>
            ),
            homepage: (
              <Panel title="Homepage announcements" headingLevel={2}>
                <Field label="Announcement title" id="sample-title" />
              </Panel>
            ),
            activity: (
              <Panel title="Activity report" headingLevel={2}>
                <Field label="Filter pages" id="sample-page" />
              </Panel>
            ),
            thresholds: (
              <Panel title="Strength thresholds" headingLevel={2}>
                <Field label="Filter requirements" id="sample-tier" />
              </Panel>
            )
          }}
        />
      </ExampleShell>
    )
  }
}
export const Sections = example(false, '')
export const Direct = example(true, 'activity')
