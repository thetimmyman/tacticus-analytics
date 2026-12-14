import { PlayerLinkScope } from '@/app/components/ui/PlayerLink'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { DesktopChrome } from '@/app/components/navigation/DesktopChrome'
import { MobileNav } from '@/app/components/navigation/MobileNav'

export function ExampleShell({
  role,
  children,
  afterMain,
  seed,
  appAdmin = false,
  inactive = false
}: {
  role: 'member' | 'officer' | 'leader'
  seed?: (client: QueryClient) => void
  inactive?: boolean
  appAdmin?: boolean
  children?: React.ReactNode
  afterMain?: React.ReactNode
}) {
  const [client] = useState(() => {
    const store = new QueryClient({
      defaultOptions: {
        queries: { retry: false, refetchOnWindowFocus: false }
      }
    })
    seed?.(store)
    return store
  })
  const user = { id: `example-${inactive ? 'inactive' : role}-user` }
  const profile = inactive
    ? null
    : {
        display_name: 'Example Vanguard with a long display name',
        guild_code: 'EXAMPLE',
        is_app_admin: appAdmin,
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
      <div className="mobile-page-bottom-reserve">
        <main
          id="main-content"
          className="mx-auto w-full max-w-[1680px] min-w-0 px-3 py-4 sm:px-4 sm:py-5 lg:px-6 xl:px-8"
        >
          <PlayerLinkScope role={profile?.role}>
            {children ?? (
              <>
                <h1 className="text-lg font-semibold">
                  Example guild overview
                </h1>
                <p className="mt-2 text-sm">
                  Synthetic shell fixture. No live account or data source is
                  connected.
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
              </>
            )}
          </PlayerLinkScope>
        </main>
        {afterMain}
      </div>
    </QueryClientProvider>
  )
}
