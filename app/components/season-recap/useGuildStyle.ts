import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dbClient } from '@/app/lib/db/client'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { getGuildTheme, getGuildThemeClient } from '@/app/lib/theme-system'
import { guildStyle, type GuildStyle } from './identity'

function defaults(code: string) {
  const theme = getGuildTheme(code)
  const style = guildStyle(
    code,
    theme === getGuildTheme(null) ? undefined : theme
  )
  return style
}

async function loadStyle(
  code: string,
  signal: AbortSignal
): Promise<GuildStyle> {
  const [theme, media] = await Promise.allSettled([
    getGuildThemeClient(code),
    dbClient()
      .from('guild_config')
      .select('logo_url,banner_url')
      .eq('guild_code', code)
      .abortSignal(signal)
      .maybeSingle()
  ])
  const selected =
    theme.status === 'fulfilled' ? theme.value : getGuildTheme(code)
  const style = guildStyle(
    code,
    selected === getGuildTheme(null) ? undefined : selected,
    media.status === 'fulfilled' ? media.value.data : null,
    process.env.NEXT_PUBLIC_SUPABASE_URL
  )
  return { ...defaults(code), ...style }
}

// Scope by the guild being reported, independently of the viewer's site theme.
export function useGuildStyle(guild: string) {
  const code = normalizeGuildIdentifier(guild)
  const { data, isPending } = useQuery({
    queryKey: ['recap-guild-style', code],
    queryFn: ({ signal }) => loadStyle(code, signal),
    enabled: !!code,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false
  })
  const style = useMemo(() => data ?? defaults(code), [code, data])
  return { style, loading: !!code && isPending }
}
