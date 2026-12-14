'use client'

import { useEffect, useState, useCallback } from 'react'

interface VersionInfo {
  buildId: string
  buildTime: string
  version: string
  refreshRequiredToken: string | null
}

const CHECK_INTERVAL = 5 * 60 * 1000 // Check every 5 minutes

// Not credentials: opaque deploy markers, kept so the banner does not re-prompt.
const BUILD_STORAGE_KEY = 'app-build-id'
const REFRESH_TOKEN_STORAGE_KEY = 'app-refresh-required-token'
const DISMISSED_REFRESH_TOKEN_STORAGE_KEY =
  'app-dismissed-refresh-required-token'

function normalizeRefreshRequiredToken(
  value: string | null | undefined
): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const normalizedToken = value.trim()
  return normalizedToken.length > 0 ? normalizedToken : null
}

function syncStoredRefreshRequiredToken(refreshRequiredToken: string | null) {
  if (refreshRequiredToken) {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshRequiredToken)
    return
  }

  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
}

function storeActiveVersion(versionInfo: VersionInfo) {
  localStorage.setItem(BUILD_STORAGE_KEY, versionInfo.buildId)
  syncStoredRefreshRequiredToken(
    normalizeRefreshRequiredToken(versionInfo.refreshRequiredToken)
  )
}

/** Polls /api/version every 5 minutes; prompts only when refreshRequiredToken advances. */
export function VersionChecker() {
  const [newVersionAvailable, setNewVersionAvailable] = useState(false)
  const [isVisible, setIsVisible] = useState(true)
  const [pendingRefreshRequiredToken, setPendingRefreshRequiredToken] =
    useState<string | null>(null)

  const checkVersion = useCallback(async () => {
    try {
      const response = await fetch('/api/version', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      })

      if (!response.ok) return

      const data: VersionInfo = await response.json()
      const latestRefreshRequiredToken = normalizeRefreshRequiredToken(
        data.refreshRequiredToken
      )
      const storedBuildId = localStorage.getItem(BUILD_STORAGE_KEY)
      const storedRefreshRequiredToken = normalizeRefreshRequiredToken(
        localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)
      )
      const dismissedRefreshRequiredToken = normalizeRefreshRequiredToken(
        localStorage.getItem(DISMISSED_REFRESH_TOKEN_STORAGE_KEY)
      )

      if (!storedBuildId) {
        storeActiveVersion({
          ...data,
          refreshRequiredToken: latestRefreshRequiredToken
        })
        return
      }

      if (storedBuildId === data.buildId) {
        syncStoredRefreshRequiredToken(latestRefreshRequiredToken)

        if (
          dismissedRefreshRequiredToken &&
          dismissedRefreshRequiredToken === latestRefreshRequiredToken
        ) {
          localStorage.removeItem(DISMISSED_REFRESH_TOKEN_STORAGE_KEY)
        }

        return
      }

      const shouldPromptForRefresh = Boolean(
        latestRefreshRequiredToken &&
        latestRefreshRequiredToken !== storedRefreshRequiredToken &&
        latestRefreshRequiredToken !== dismissedRefreshRequiredToken
      )

      if (shouldPromptForRefresh) {
        setPendingRefreshRequiredToken(latestRefreshRequiredToken)
        setNewVersionAvailable(true)
        setIsVisible(true)
        return
      }

      storeActiveVersion({
        ...data,
        refreshRequiredToken: latestRefreshRequiredToken
      })
      setPendingRefreshRequiredToken(null)
      setNewVersionAvailable(false)

      if (
        dismissedRefreshRequiredToken &&
        dismissedRefreshRequiredToken === latestRefreshRequiredToken
      ) {
        localStorage.removeItem(DISMISSED_REFRESH_TOKEN_STORAGE_KEY)
      }
    } catch {
      // Fail silently.
    }
  }, [])

  useEffect(() => {
    // Asynchronous, not a direct setState in the effect.
    const handleMount = async () => {
      await checkVersion()
    }
    handleMount()

    const interval = setInterval(checkVersion, CHECK_INTERVAL)

    return () => clearInterval(interval)
  }, [checkVersion])

  const handleRefresh = () => {
    localStorage.removeItem(BUILD_STORAGE_KEY)
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
    localStorage.removeItem(DISMISSED_REFRESH_TOKEN_STORAGE_KEY)
    window.location.reload()
  }

  const handleDismiss = () => {
    if (pendingRefreshRequiredToken) {
      localStorage.setItem(
        DISMISSED_REFRESH_TOKEN_STORAGE_KEY,
        pendingRefreshRequiredToken
      )
    }

    setIsVisible(false)
    setNewVersionAvailable(false)
  }

  if (!newVersionAvailable || !isVisible) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-9999 border-b border-(--card-border) bg-(--dropdown-bg-solid) px-4 py-2 text-primary-wh40k shadow-lg"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <span className="text-center text-sm font-medium">
          A refresh is required to apply the latest update.
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k hover:from-(--cta-to) hover:to-(--cta-from) hover:filter-none focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Refresh Now
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-(--card-border) px-3 py-2 text-sm font-medium text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  )
}
