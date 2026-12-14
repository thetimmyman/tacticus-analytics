import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js'
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js'
import { RosterDevelopmentClient } from '@/app/(dashboard)/roster-development/RosterDevelopmentClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { createMemberExample } from '../../../.storybook/fixtures/member-analysis'
import { developmentResponse } from '../../../.storybook/fixtures/roster-development'
const meta: Meta = {
  title: 'UI/Roster Development',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/roster-development' } }
  },
  beforeEach: () => {
    const original = window.fetch
    const calls = new Map<string, number>()
    const members = createMemberExample()
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      )
      if (url.pathname.startsWith('/api/')) {
        const scene =
          new URLSearchParams(location.search).get('id')?.split('--')[1] ??
          'overview'
        const attempt = (calls.get(url.pathname) ?? 0) + 1
        calls.set(url.pathname, attempt)
        performance.mark('development-example:' + url.pathname)
        if (
          url.pathname === '/api/roster-development/member-gaps' ||
          url.pathname === '/api/roster-development/scoring-config'
        )
          return members(scene, url, init, attempt)
        return developmentResponse(scene, url, init, attempt)
      }
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj<typeof meta>

// Model the App Router committing the replacement URL within the preview.
function Example({ selection = 'season=112' }: { selection?: string }) {
  const router = useRouter()
  const [search, setSearch] = useState(() => new URLSearchParams(selection))
  const previewRouter = useMemo(
    () => ({
      ...router,
      push: (href: string) => {
        setSearch(new URL(href, location.origin).searchParams)
      },
      replace: (href: string) => {
        setSearch(new URL(href, location.origin).searchParams)
      }
    }),
    [router]
  )
  return (
    <AppRouterContext.Provider value={previewRouter}>
      <SearchParamsContext.Provider value={search}>
        <ExampleShell role="officer">
          <RosterDevelopmentClient guildCode="EXAMPLE" />
        </ExampleShell>
      </SearchParamsContext.Provider>
    </AppRouterContext.Provider>
  )
}

export const Overview: Story = { render: () => <Example /> }
export const Full: Story = {
  render: () => <Example selection="season=112&tab=development" />
}
export const Previous: Story = {
  render: () => <Example selection="season=111" />
}
export const Retry: Story = { render: () => <Example /> }
export const Unavailable: Story = { render: () => <Example /> }
export const Restricted: Story = { render: () => <Example /> }
export const Empty: Story = { render: () => <Example /> }
export const Unlinked: Story = { render: () => <Example /> }
export const Unread: Story = { render: () => <Example /> }
export const Members: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberConflict: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberError: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberConfigError: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberSaveError: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberNoTargets: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberEmpty: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberReadOnly: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
export const MemberDenied: Story = {
  render: () => <Example selection="season=112&tab=members" />
}
