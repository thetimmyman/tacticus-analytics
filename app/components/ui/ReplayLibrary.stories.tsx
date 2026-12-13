import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useEffect, useState } from 'react'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import {
  replayHeroes,
  replayPage
} from '../../../.storybook/fixtures/replay-library'
import { ReplayLibrary } from '@/app/(dashboard)/replays/ReplayCatalogClient'

const meta: Meta = {
  title: 'UI/Replay Library',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/replays' } }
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
function Example({
  scene = 'gallery',
  initial = ''
}: {
  scene?: string
  initial?: string
}) {
  const [current, setCurrent] = useState(scene)
  const [query, setQuery] = useState(initial)
  useEffect(() => {
    const pop = () =>
      setQuery(new URL(location.href).searchParams.get('filters') ?? initial)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [initial])
  return (
    <ExampleShell
      role="member"
      seed={(client) => client.setQueryData(['hero-catalog'], replayHeroes)}
    >
      <ReplayLibrary
        {...replayPage(query, current)}
        navigateAction={(next) => {
          if (next === null) {
            setCurrent('gallery')
            return
          }
          const url = new URL(location.href)
          url.searchParams.set('filters', next)
          window.history.pushState(null, '', url)
          setQuery(next)
        }}
      />
    </ExampleShell>
  )
}
export const Gallery: Story = { render: () => <Example /> }
export const Linked: Story = {
  render: () => <Example initial="boss=Magnus&board=GB_Magnus_01&sort=recent" />
}
export const OldPage: Story = {
  render: () => <Example initial="page=80&boss=Magnus" />
}
export const Member: Story = {
  render: () => <Example scene="member" initial="q=run+5" />
}
export const Retry: Story = {
  render: () => <Example scene="retry" initial="unit=Bellator" />
}
export const Options: Story = {
  render: () => <Example scene="options" initial="board=GB_Mortarion_01" />
}
