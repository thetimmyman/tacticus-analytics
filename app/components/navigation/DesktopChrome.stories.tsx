import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { DesktopChrome } from './DesktopChrome'
import { MobileNav } from './MobileNav'

const meta: Meta<typeof DesktopChrome> = {
  id: 'navigation-desktop-chrome',
  title: 'Navigation/DesktopChrome',
  component: DesktopChrome,
  parameters: { layout: 'fullscreen' }
}
export default meta
type Story = StoryObj<typeof meta>

function ExampleShell({
  role,
  inactive = false
}: {
  role: 'member' | 'officer'
  inactive?: boolean
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false }
        }
      })
  )
  const user = { id: `example-${inactive ? 'inactive' : role}-user` }
  const profile = inactive
    ? null
    : {
        display_name: 'Example Vanguard with a long display name',
        guild_code: 'EXAMPLE',
        role
      }
  return (
    <QueryClientProvider client={client}>
      <DesktopChrome
        user={user}
        profile={profile}
        effectiveRole={inactive ? 'member' : role}
        hasProfile={!inactive}
        hideAnalytics={inactive}
        initialLatestSeason="112"
      />
      <MobileNav
        user={user}
        profile={profile}
        effectiveRole={inactive ? 'member' : role}
        hasProfile={!inactive}
        hideAnalytics={inactive}
        currentSeason="112"
        onLogout={() => undefined}
      />
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1680px] px-4 py-8 mobile-page-bottom-reserve lg:px-6 xl:px-8"
      >
        <h1 className="text-lg font-semibold">Example guild overview</h1>
        <p className="mt-2 text-sm">
          Synthetic shell fixture. No live account or data source is connected.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-sm"
            >
              Example card {n}
            </div>
          ))}
        </div>
      </main>
    </QueryClientProvider>
  )
}

export const Member: Story = {
  render: () => <ExampleShell role="member" />
}
export const Officer: Story = {
  render: () => <ExampleShell role="officer" />,
  parameters: { nextjs: { navigation: { pathname: '/wars/lineups/offense' } } }
}
export const InactiveAccount: Story = {
  render: () => <ExampleShell role="member" inactive />
}
