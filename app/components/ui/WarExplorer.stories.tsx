import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js'
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime.js'
import GuildWarExplorerClient from '@/app/(dashboard)/war-explorer/GuildWarExplorerClient'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { resetExplorer } from '../../../.storybook/fixtures/war-explorer'
const meta: Meta = {
  title: 'UI/War Explorer',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/war-explorer' } }
  },
  beforeEach: () => resetExplorer()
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
        <ExampleShell role="member">
          <GuildWarExplorerClient guildCode="EXAMPLE" />
        </ExampleShell>
      </SearchParamsContext.Provider>
    </AppRouterContext.Provider>
  )
}

export const Overview: Story = { render: () => <Example /> }

export const Shared: Story = {
  render: () => (
    <Example selection="season=112&tab=activity&filter=guild&page=1" />
  )
}
export const Moved: Story = {
  render: () => <Example selection="season=112&tab=zones&page=99" />
}
export const Retry: Story = {
  render: () => <Example selection="season=112&tab=zones" />
}
export const Empty: Story = { render: () => <Example /> }
export const Incomplete: Story = {
  render: () => <Example selection="season=112&tab=activity" />
}
export const Long: Story = { render: () => <Example /> }
