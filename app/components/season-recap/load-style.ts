import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { getGuildTheme, getGuildThemeClient } from '@/app/lib/theme-system'
import { guildStyle, type GuildStyle } from './identity'

export function defaultStyle(code: string) {
  const theme = getGuildTheme(code)
  return guildStyle(code, theme === getGuildTheme(null) ? undefined : theme)
}

export async function loadStyle(
  db: TypedSupabaseClient,
  code: string,
  signal?: AbortSignal
): Promise<GuildStyle> {
  const row = db
    .from('guild_config')
    .select('logo_url,banner_url')
    .eq('guild_code', code)
  const [theme, media] = await Promise.allSettled([
    getGuildThemeClient(code, db),
    (signal ? row.abortSignal(signal) : row).maybeSingle()
  ])
  const selected =
    theme.status === 'fulfilled' ? theme.value : getGuildTheme(code)
  const style = guildStyle(
    code,
    selected === getGuildTheme(null) ? undefined : selected,
    media.status === 'fulfilled' ? media.value.data : null,
    process.env.NEXT_PUBLIC_SUPABASE_URL
  )
  return { ...defaultStyle(code), ...style }
}
