import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { defaultStyle, loadStyle } from './load-style'

// Scope by the guild being reported, independently of the viewer's site theme.
export function useGuildStyle(guild: string) {
  const code = normalizeGuildIdentifier(guild)
  const { data, isPending } = useQuery({
    queryKey: ['recap-guild-style', code],
    queryFn: ({ signal }) => loadStyle(dbClient(), code, signal),
    enabled: !!code,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false
  })
  const style = useMemo(() => data ?? defaultStyle(code), [code, data])
  return { style, loading: !!code && isPending }
}
