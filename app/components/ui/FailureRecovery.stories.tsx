import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState } from 'react'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import { GlobalFallback } from '@/app/components/error/GlobalFallback'
import { SectionFallback } from '@/app/components/error/SectionFallback'
import { assignmentFailure, pageFailure } from '@/app/components/error/recovery'

const meta: Meta = {
  title: 'UI/Failure recovery',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/dashboard' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
type Screen =
  'page' | 'assignments' | 'global' | 'chart' | 'data' | 'section' | 'details'
function Example({ screen }: { screen: Screen }) {
  const [action, setAction] = useState('')
  const retry = () => setAction('Retried')
  const reference =
    'ExampleReferenceWithManyCharactersToCheckNarrowPhoneLayouts'
  if (action)
    return (
      <main className="p-4">
        <h1>{action}</h1>
      </main>
    )
  if (screen === 'global')
    return <GlobalFallback retry={retry} reference={reference} />
  if (screen === 'page' || screen === 'assignments')
    return (
      <main className="px-3">
        <RecoveryPanel
          notice={screen === 'page' ? pageFailure : assignmentFailure}
          retry={retry}
          embedded={screen === 'assignments'}
          reference={reference}
        />
      </main>
    )
  const compact = screen === 'chart' || screen === 'data'
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-3 py-6 text-primary-wh40k">
      <h1 className="text-xl font-bold">Raid report</h1>
      {compact ? (
        <SectionFallback
          retry={retry}
          variant={screen}
          title={
            screen === 'chart'
              ? 'Damage trend unavailable'
              : 'Failed to load battle log'
          }
        />
      ) : (
        <SectionFallback
          retry={retry}
          error={Object.assign(new Error('Example component is unavailable.'), {
            stack:
              'ExampleSectionNameThatWrapsEvenWhenThereAreNoSpacesInTheDescriptionOrReference'
          })}
          reference={reference}
          showDetails={screen === 'details'}
          home={() => setAction('Home')}
          reload={() => setAction('Reloaded')}
        />
      )}
    </main>
  )
}
function story(screen: Screen): Story {
  return { render: () => <Example screen={screen} /> }
}
export const Page = story('page')
export const Assignments = story('assignments')
export const Global = story('global')
export const Chart = story('chart')
export const Data = story('data')
export const Section = story('section')
export const Details = story('details')
