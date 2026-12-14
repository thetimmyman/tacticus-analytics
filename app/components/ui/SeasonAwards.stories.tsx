import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useState, useRef } from 'react'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { exampleAwards } from '../../../.storybook/fixtures/season-awards'
import { SeasonAwards } from '@/app/components/votlw/SeasonAwards'
import Settings from '@/app/components/votlw/VOTLWGuildSettingsPanel'

const meta: Meta = {
  title: 'UI/Season Awards',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/votlw' } }
  },
  beforeEach: () => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) return Response.json({})
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>
type Scene =
  | 'final'
  | 'member'
  | 'unknown'
  | 'missing'
  | 'loading'
  | 'retry'
  | 'empty'
  | 'stale'
  | 'conflict'
  | 'noGuild'
function Example({ scene }: { scene: Scene }) {
  const [ready, setReady] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const saves = useRef(0)
  const [options, change] = useState({
    initialApplyTokenOffenderFiltering: true,
    initialOffenderThreshold: 4,
    initialAbuserThreshold: scene === 'conflict' ? 15 : 5
  })
  const issue = !ready && scene === 'retry'
  const old = !ready && scene === 'stale'
  const member = scene === 'member'
  const data = {
    ...exampleAwards,
    ended: scene === 'unknown' || old ? null : !member,
    improvementUnavailable: scene === 'missing',
    missingUsage: scene === 'missing',
    applyTokenOffenderFiltering: options.initialApplyTokenOffenderFiltering,
    offenderThreshold: options.initialOffenderThreshold,
    abuserThreshold: options.initialAbuserThreshold,
    ...(scene === 'empty'
      ? { playerPoints: [], seasonAwards: null, setWinners: [], attempts: 0 }
      : {})
  }
  return (
    <ExampleShell role={member ? 'member' : 'officer'}>
      <SeasonAwards
        season="112"
        guild={scene === 'noGuild' ? '' : 'EXAMPLE'}
        record={scene === 'loading' || issue ? undefined : data}
        loading={scene === 'loading'}
        failed={issue || old}
        refreshing={refreshing}
        refreshAction={() => {
          setRefreshing(true)
          setTimeout(() => {
            setReady(true)
            setRefreshing(false)
          }, 550)
        }}
        settings={
          ['final', 'conflict'].includes(scene) && (
            <Settings
              guildCode="EXAMPLE"
              userRole="officer"
              {...options}
              onRefresh={() =>
                change({ ...options, initialOffenderThreshold: 3 })
              }
              saveAction={async (input) => {
                if (++saves.current === 1)
                  return { success: false, conflict: scene === 'conflict' }
                change({
                  initialApplyTokenOffenderFiltering:
                    input.applyTokenOffenderFiltering,
                  initialAbuserThreshold: input.tokenAbuserThreshold,
                  initialOffenderThreshold: input.tokenOffenderThreshold
                })
                return { success: true }
              }}
            />
          )
        }
      />
    </ExampleShell>
  )
}
export const Final: Story = { render: () => <Example scene="final" /> }
export const Member: Story = { render: () => <Example scene="member" /> }
export const Unknown: Story = { render: () => <Example scene="unknown" /> }
export const Missing: Story = { render: () => <Example scene="missing" /> }
export const Loading: Story = { render: () => <Example scene="loading" /> }
export const Retry: Story = { render: () => <Example scene="retry" /> }
export const Empty: Story = { render: () => <Example scene="empty" /> }
export const Stale: Story = { render: () => <Example scene="stale" /> }
export const Conflict: Story = { render: () => <Example scene="conflict" /> }
export const NoGuild: Story = { render: () => <Example scene="noGuild" /> }
