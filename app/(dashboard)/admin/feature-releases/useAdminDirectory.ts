'use client'

import { useEffect, useState } from 'react'
import { isRecord } from '@/app/lib/utils/coerce'
import type { Guild, RoleType, UserResult } from './user-manager-shared'

export type DirectoryUser = UserResult & {
  is_self?: boolean
  expired?: RoleType[]
}
export const initialFilters = {
  query: '',
  guild: '',
  role: '',
  account: '',
  offset: 0
}
export type DirectoryFilters = typeof initialFilters

interface Page {
  users: DirectoryUser[]
  total: number
  matchedBy?: 'email'
}

function readPage(payload: unknown): Page {
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.users) ||
    !payload.users.every(
      (user) =>
        isRecord(user) &&
        (typeof user.user_id === 'string' || user.user_id === null) &&
        typeof user.is_app_admin === 'boolean' &&
        typeof user.is_alpha_tester === 'boolean' &&
        typeof user.is_beta_tester === 'boolean'
    ) ||
    typeof payload.total !== 'number' ||
    !Number.isSafeInteger(payload.total) ||
    payload.total < payload.users.length
  ) {
    throw new Error('Invalid user directory')
  }
  return {
    users: payload.users,
    total: payload.total,
    matchedBy: payload.matchedBy === 'email' ? 'email' : undefined
  }
}

function readGuilds(payload: unknown): Guild[] {
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.guilds) ||
    !payload.guilds.every((row) => typeof row?.guild_code === 'string')
  )
    throw new Error('Invalid guild list')
  return payload.guilds
}

type ReadResult<T> =
  | { key: string; data: T; failed: false }
  | { key: string; data: null; failed: true }

// Never let rows, actions or errors from another query survive a new request.
// Ignore late providers even if a transport could not honour cancellation.
export function useAdminRead<T>(
  path: string | null,
  parse: (payload: unknown) => T,
  delay = 0
) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<ReadResult<T> | null>(null)
  const key = version + ' ' + path
  useEffect(() => {
    setResult(null)
    if (!path) return
    const controller = new AbortController()
    const expire = window.setTimeout(() => {
      controller.abort()
      setResult({ key, data: null, failed: true })
    }, 15000 + delay)
    async function read(url: string) {
      try {
        const response = await fetch(url, {
          cache: 'no-store',
          signal: controller.signal
        })
        if (!response.ok) throw new Error('Admin request failed')
        const data = parse(await response.json())
        if (!controller.signal.aborted) setResult({ key, data, failed: false })
      } catch {
        if (!controller.signal.aborted)
          setResult({ key, data: null, failed: true })
      } finally {
        window.clearTimeout(expire)
      }
    }
    const timer = window.setTimeout(() => void read(path), delay)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.clearTimeout(expire)
    }
  }, [path, key, parse, delay])
  const current = result?.key === key ? result : null
  return {
    data: current?.data ?? null,
    failed: current?.failed ?? false,
    refresh: () => setVersion((n) => n + 1)
  }
}

export function useAdminDirectory(filters: DirectoryFilters) {
  const { guild, role, account, offset } = filters
  const query = filters.query.trim()
  const hint =
    query.length === 1
      ? 'Type at least 2 characters to search.'
      : /[^\p{L}\p{M}\p{N}_+@.' -]/u.test(query)
        ? 'Search with letters, numbers, a player ID or an email address.'
        : ''
  // Fit a guild on one page so its entire membership can be reviewed.
  const limit = guild ? 100 : 25
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset)
  })
  if (query) params.set('q', query)
  if (guild) params.set('guild_code', guild)
  if (role) params.set('role', role)
  if (account) params.set('has_account', account)
  const results = useAdminRead(
    hint ? null : '/api/admin/users/search?' + params,
    readPage,
    query && offset === 0 ? 250 : 0
  )
  const guilds = useAdminRead('/api/admin/users/guilds', readGuilds)
  const entireGuild = Boolean(
    guild &&
    !query &&
    !role &&
    account !== 'false' &&
    offset === 0 &&
    results.data &&
    results.data.total === results.data.users.length
  )
  return { results, guilds, hint, limit, entireGuild }
}
