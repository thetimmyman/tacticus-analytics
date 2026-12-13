'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import ApiKeyManagementClient from './ApiKeyManagementClient'
import type { GuildConfig } from './connection'

// A successful write changes both this panel and the inherited sync notice.
// Refresh their server readings together without navigating away from the result.
export function GuildConnection({
  initialConfig,
  canRemove
}: {
  initialConfig: GuildConfig
  canRemove: boolean
}) {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  return (
    <ApiKeyManagementClient
      initialConfig={initialConfig}
      canRemove={canRemove}
      refreshing={refreshing}
      refreshAction={() => startRefresh(() => router.refresh())}
    />
  )
}
