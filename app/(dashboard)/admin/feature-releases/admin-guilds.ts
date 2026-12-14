import {
  formatGuildDisplayLabel,
  formatGuildCodeFallback,
  isGuildUuid
} from '@/app/lib/format/guild'
import { isRecord } from '@/app/lib/utils/coerce'
import type { Guild } from './user-manager-shared'

export function guildLabel(guild: Guild) {
  return formatGuildDisplayLabel(
    { display_name: guild.guild_name },
    guild.guild_code
  )
}

export function readGuilds(payload: unknown): Guild[] {
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.guilds) ||
    !payload.guilds.every((row) => typeof row?.guild_code === 'string')
  )
    throw new Error('Invalid guild list')
  return payload.guilds
}

export function visibleGuildCode(guild: Guild) {
  const tag = formatGuildCodeFallback(guild.guild_code)
  return isGuildUuid(guild.guild_code) || tag === guildLabel(guild) ? '' : tag
}
