'use client'

import { useCallback, useEffect, useState, useRef } from 'react'

import { getErrorMessage } from './error-helpers'
import { createEmptyStatus, shortCooldown, logger } from './parse'
import type { ExportStatusType, PlayerAvailability, StatusState } from './types'

export type AvailabilityFilter = 'full' | 'capped' | 'bombs'

interface UseAvailabilityExportOptions {
  guildCode: string
  season: string
  players: PlayerAvailability[]
  totalTokensAvailable: number
  totalBombsAvailable: number
  cappedPlayers: number
}

interface DiscordIdentityMaps {
  usernames: Record<string, string>
  userIds: Record<string, string>
}

export function buildDiscordIdentityMaps(
  members: Array<{
    display_name: string
    discord_username?: string
    discord_user_id?: string
  }>
): DiscordIdentityMaps {
  const usernames: Record<string, string> = {}
  const userIds: Record<string, string> = {}

  members.forEach((member) => {
    if (member.discord_user_id) {
      userIds[member.display_name] = member.discord_user_id
    }

    const discordName = member.discord_username
    usernames[member.display_name] =
      discordName && !/^\d+$/.test(discordName) && !discordName.includes('@')
        ? discordName
        : member.display_name
  })

  return { usernames, userIds }
}

export function buildAvailabilityDiscordText({
  season,
  players,
  totalTokensAvailable,
  totalBombsAvailable,
  cappedPlayers,
  filterType,
  useMentions,
  discordUsernames,
  discordUserIds
}: Omit<UseAvailabilityExportOptions, 'guildCode'> & {
  filterType: AvailabilityFilter
  useMentions: boolean
  discordUsernames: Record<string, string>
  discordUserIds: Record<string, string>
}): string {
  let filteredPlayers = [...players]
  let titleSuffix = ''

  if (filterType === 'capped') {
    filteredPlayers = players.filter((player) => player.tokens_available >= 3)
    titleSuffix = ' - Capped Players'
  } else if (filterType === 'bombs') {
    filteredPlayers = players.filter((player) => player.bombs_available > 0)
    titleSuffix = ' - Bombs Available'
  }

  const resolveName = (name?: string, forMention = false) => {
    if (!name) return 'Unknown'
    if (forMention && useMentions && discordUserIds[name]) {
      return `<@${discordUserIds[name]}>`
    }
    return discordUsernames[name] || name
  }

  const lines = [`**GR Availability - S${season}${titleSuffix}**`]
  if (filterType !== 'full') {
    if (filteredPlayers.length === 0) {
      lines.push('None')
    } else {
      const names = filteredPlayers
        .map((player) => resolveName(player.display_name, true))
        .join(', ')
      lines.push(
        `${filteredPlayers.length} player${filteredPlayers.length !== 1 ? 's' : ''}: ${names}`
      )
    }
    return lines.join('\n')
  }

  lines.push(
    `Tokens: ${totalTokensAvailable} | Bombs: ${totalBombsAvailable} | Capped: ${cappedPlayers}/${players.length}`,
    '```',
    'Player         T  Next   B Btl',
    '----------------------------'
  )

  filteredPlayers.forEach((player) => {
    const playerName = resolveName(player.display_name)
      .substring(0, 14)
      .padEnd(14, ' ')
    const timer = shortCooldown(
      player.token_cooldown || player.time_to_next_token
    )
    const nextToken =
      player.tokens_available >= 3
        ? '      '
        : (timer === '—' ? '--' : timer.replace(/\s/g, '')).padEnd(6, ' ')
    const bomb = player.bombs_available > 0 ? 'Y' : 'N'
    const battles = String(player.battles_with_damage).padStart(3, ' ')
    lines.push(
      `${playerName} ${player.tokens_available}  ${nextToken} ${bomb} ${battles}`
    )
  })
  lines.push('```')
  return lines.join('\n')
}

export function useAvailabilityExport(options: UseAvailabilityExportOptions) {
  const [exporting, setExporting] = useState(false)
  const [exportStatus, setExportStatus] =
    useState<StatusState<ExportStatusType>>(
      createEmptyStatus<ExportStatusType>()
    )
  const [discordIdentities, setDiscordIdentities] =
    useState<DiscordIdentityMaps>({ usernames: {}, userIds: {} })

  useEffect(() => {
    if (!options.guildCode) return
    let active = true

    const loadDiscordIdentities = async () => {
      try {
        const response = await fetch(
          `/api/discord/verified-members?guild_code=${encodeURIComponent(options.guildCode)}`,
          { method: 'GET', headers: { Accept: 'application/json' } }
        )
        const payload = (await response.json()) as {
          members?: Array<{
            display_name: string
            discord_username?: string
            discord_user_id?: string
          }>
        }
        if (!response.ok) {
          logger.error(
            { status: response.status },
            '[GRAvailability] Failed to fetch verified Discord members:'
          )
          return
        }
        if (active) {
          setDiscordIdentities(buildDiscordIdentityMaps(payload.members ?? []))
        }
      } catch (error) {
        logger.error({ err: error }, 'Error fetching Discord usernames:')
      }
    }

    void loadDiscordIdentities()
    return () => {
      active = false
    }
  }, [options.guildCode])

  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timeout.current !== null) clearTimeout(timeout.current)
    },
    []
  )
  const prepare = (filterType: AvailabilityFilter, mentions: boolean) => {
    const content = buildAvailabilityDiscordText({
      ...options,
      filterType,
      useMentions: mentions,
      discordUsernames: discordIdentities.usernames,
      discordUserIds: discordIdentities.userIds
    })
    const names = new Map(
      Object.entries(discordIdentities.userIds).map(([name, id]) => [
        id,
        discordIdentities.usernames[name] || name
      ])
    )
    return {
      content,
      preview: content.replace(
        /<@(\d+)>/g,
        (_, id: string) => '@' + (names.get(id) ?? 'linked player')
      )
    }
  }
  const exportToDiscord = useCallback(
    async (postToWebhook: boolean, content: string) => {
      if (timeout.current !== null) clearTimeout(timeout.current)
      if (!options.guildCode) {
        setExportStatus({
          type: 'error',
          message: 'Guild code is missing. Unable to export availability.'
        })
        timeout.current = setTimeout(
          () => setExportStatus(createEmptyStatus()),
          5000
        )
        return false
      }

      setExporting(true)
      setExportStatus(createEmptyStatus())
      try {
        if (!postToWebhook) {
          await navigator.clipboard.writeText(content)
          setExportStatus({ type: 'success', message: 'Copied to clipboard!' })
        } else {
          let response: Response
          try {
            response = await fetch('/api/discord-webhooks/post-availability', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ guild: options.guildCode, content })
            })
          } catch {
            throw new Error(
              'Network error. Please check your connection and try again.'
            )
          }

          const contentType = response.headers.get('content-type')
          if (contentType?.includes('application/json')) {
            const data = await response.json()
            if (!response.ok) {
              throw new Error(
                getErrorMessage(data, 'Failed to post to Discord')
              )
            }
            setExportStatus({ type: 'success', message: 'Posted to Discord!' })
          } else {
            // Non-JSON (likely an HTML auth redirect).
            const text = await response.text()
            if (text.includes('<!DOCTYPE') || text.includes('<html')) {
              throw new Error(
                'Authentication required. Please log out and log back in.'
              )
            }
            throw new Error('Failed to post to Discord. Please try again.')
          }
        }
        timeout.current = setTimeout(
          () => setExportStatus(createEmptyStatus()),
          4000
        )
        return true
      } catch (error) {
        if (!postToWebhook) {
          setExportStatus({
            type: 'error',
            message:
              'Automatic copy was unavailable. Select the prepared text to copy it.'
          })
          return false
        }
        logger.error({ err: error }, 'Export error:')
        const message = error instanceof Error ? error.message : 'Export failed'
        setExportStatus({
          type: 'error',
          message:
            message.includes('<!DOCTYPE') ||
            message.includes('<html') ||
            message.includes('Authentication required')
              ? 'Authentication required. Please log out and log back in.'
              : message
        })
        return false
      } finally {
        setExporting(false)
      }
    },
    [options.guildCode]
  )

  return {
    exporting,
    exportStatus,
    exportToDiscord,
    prepare,
    clearExport: () => setExportStatus(createEmptyStatus())
  }
}
