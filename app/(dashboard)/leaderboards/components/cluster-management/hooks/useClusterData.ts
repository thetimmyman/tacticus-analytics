'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { dbClient } from '@/app/lib/db/client'
import { extractErrorMessage as extractCanonicalErrorMessage } from '@/app/lib/utils/error-message'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger(
  'leaderboards.components.cluster-management.hooks.useClusterData'
)
import { useClusterContext } from '@/app/hooks/useClusterContext'
import type {
  Guild,
  GuildDiscordLink,
  ClusterInvite,
  RawInvite,
  RawGuildLink,
  DiscordLinksResponse
} from '../types'
import { resolveApiOwnerDisplay } from '../utils/apiOwner'

// guild_config.user_id is text; filter non-UUIDs before querying uuid player_mapping.user_id.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function extractErrorMessage(error: unknown): string {
  return extractCanonicalErrorMessage(error, 'Unknown error')
}

interface UseClusterDataOptions {
  clusterCode?: string
}

type ClusterGuildRow = {
  guild_code: string
  guild_tag: string | null
  display_name: string | null
  user_id: string | null
  API_Owner: string | null
  api_key_is_valid: boolean | null
  api_key_last_validated: string | null
  enabled: boolean | null
  GR_Ranking: number | null
  GW_Ranking: number | null
  token_offender_threshold: number | null
  token_abuser_threshold: number | null
  cluster_code: string | null
}

interface UseClusterDataReturn {
  guilds: Guild[]
  loading: boolean
  guildLoadFailed: boolean
  clusterLoadFailed: boolean
  fetchClusterId: () => Promise<void>
  clusterId: string | null
  currentUserDisplayName: string | null
  discordLinks: GuildDiscordLink[]
  discordLinksLoading: boolean
  discordLinksError: string | null
  clusterInvites: ClusterInvite[]
  setGuilds: React.Dispatch<React.SetStateAction<Guild[]>>
  fetchGuilds: () => Promise<void>
  fetchDiscordLinks: () => Promise<void>
  setDiscordLinksError: React.Dispatch<React.SetStateAction<string | null>>
}

function hasGuildApiKey(
  guild: Pick<ClusterGuildRow, 'api_key_is_valid' | 'api_key_last_validated'>
): boolean {
  return (
    guild.api_key_is_valid !== null || guild.api_key_last_validated !== null
  )
}

export function useClusterData({
  clusterCode
}: UseClusterDataOptions): UseClusterDataReturn {
  const { displayName: contextDisplayName } = useClusterContext()

  const [guilds, setGuilds] = useState<Guild[]>([])
  const [loading, setLoading] = useState(true)
  const [guildLoadFailed, setGuildLoadFailed] = useState(false)
  const [clusterLoadFailed, setClusterLoadFailed] = useState(false)
  const requests = useRef({ directory: 0, discord: 0 })
  const [clusterId, setClusterId] = useState<string | null>(null)

  const [discordLinks, setDiscordLinks] = useState<GuildDiscordLink[]>([])
  const [discordLinksLoading, setDiscordLinksLoading] = useState(false)
  const [discordLinksError, setDiscordLinksError] = useState<string | null>(
    null
  )
  const [clusterInvites, setClusterInvites] = useState<ClusterInvite[]>([])

  const fetchClusterId = useCallback(async () => {
    setClusterLoadFailed(false)
    if (!clusterCode) return
    try {
      const { data, error } = await dbClient()
        .from('clusters')
        .select('id')
        .eq('cluster_code', clusterCode)
        .single()

      if (!data?.id || error) throw new Error('Cluster details unavailable')
      setClusterId(data.id)
    } catch (error) {
      logger.error({ err: error }, 'Error fetching cluster ID:')
      setClusterLoadFailed(true)
    }
  }, [clusterCode])

  const fetchGuilds = useCallback(async () => {
    const request = ++requests.current.directory
    setGuildLoadFailed(false)
    if (!clusterCode) {
      setGuilds([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      // API_Owner (an email) is not granted to authenticated, so read via /api/cluster/guilds.
      const response = await fetch(
        `/api/cluster/guilds?cluster=${encodeURIComponent(clusterCode)}`,
        { credentials: 'same-origin' }
      )
      const payload = (await response.json().catch(() => null)) as {
        success?: boolean
        error?: string
        data?: { guilds?: unknown }
      } | null

      const error =
        !response.ok || !payload?.success
          ? new Error(payload?.error ?? `Request failed (${response.status})`)
          : null
      const data = payload?.data?.guilds

      if (request !== requests.current.directory) return
      if (error || !Array.isArray(data)) {
        setGuildLoadFailed(true)
      } else {
        const guildRows = data as ClusterGuildRow[]

        // Show player display names rather than the raw (sometimes email) API_Owner.
        const ownerUserIds = Array.from(
          new Set(
            guildRows
              .map((guild) => guild.user_id)
              .filter((id): id is string => !!id && UUID_PATTERN.test(id))
          )
        )

        const playerNameByUserId = new Map<string, string>()
        if (ownerUserIds.length > 0) {
          const { data: mappingData, error: mappingError } = await dbClient()
            .rpc('get_guild_members_browser_safe')
            .in('user_id', ownerUserIds)

          if (mappingError) {
            // Non-fatal: fall back to masked API_Owner labels below.
            logger.warn(
              { err: mappingError },
              'Could not resolve owner display names from player_mapping'
            )
          } else if (Array.isArray(mappingData)) {
            for (const row of mappingData) {
              if (!row?.user_id || !row.display_name) continue
              if (row.is_current || !playerNameByUserId.has(row.user_id)) {
                playerNameByUserId.set(row.user_id, row.display_name)
              }
            }
          }
        }

        const guildData: Guild[] = guildRows.map((guild) => ({
          guild_code: guild.guild_code,
          guild_tag: guild.guild_tag,
          display_name: guild.display_name,
          has_api_key: hasGuildApiKey(guild),
          API_Owner: guild.API_Owner,
          api_owner_display: resolveApiOwnerDisplay(
            guild.API_Owner,
            guild.user_id ? playerNameByUserId.get(guild.user_id) : null
          ),
          api_key_is_valid: guild.api_key_is_valid,
          api_key_last_validated: guild.api_key_last_validated,
          enabled: Boolean(guild.enabled),
          GR_Ranking: guild.GR_Ranking,
          GW_Ranking: guild.GW_Ranking,
          token_offender_threshold: guild.token_offender_threshold,
          token_abuser_threshold: guild.token_abuser_threshold,
          cluster_code: guild.cluster_code
        }))
        if (request === requests.current.directory) setGuilds(guildData)
      }
    } catch (error) {
      logger.error({ err: error }, 'Exception in fetchGuilds:')
      if (request === requests.current.directory) setGuildLoadFailed(true)
    } finally {
      if (request === requests.current.directory) setLoading(false)
    }
  }, [clusterCode])

  const fetchDiscordLinks = useCallback(async () => {
    if (!clusterCode) return
    const request = ++requests.current.discord

    try {
      setDiscordLinksLoading(true)
      setDiscordLinksError(null)

      const response = await fetch(
        `/api/cluster/discord-links?cluster=${encodeURIComponent(clusterCode)}`,
        {
          cache: 'no-store'
        }
      )
      const payload: DiscordLinksResponse = await response.json()

      if (request !== requests.current.discord) return
      if (
        !response.ok ||
        !payload?.success ||
        !Array.isArray(payload.data?.guilds)
      ) {
        throw new Error(payload?.error ?? 'Failed to load Discord link data')
      }

      const mapInvite = (invite: RawInvite): ClusterInvite => ({
        id: invite.id,
        inviteCode: invite.inviteCode ?? invite.invite_code ?? '',
        createdAt: invite.createdAt ?? invite.created_at ?? null,
        expiresAt: invite.expiresAt ?? invite.expires_at ?? null,
        maxUses: invite.maxUses ?? invite.max_uses ?? 0,
        currentUses: invite.currentUses ?? invite.current_uses ?? 0,
        isActive: invite.isActive ?? invite.is_active ?? false
      })

      const guildRecords: GuildDiscordLink[] = (payload.data?.guilds ?? []).map(
        (guild: RawGuildLink) => ({
          guildCode: guild.guildCode,
          displayName: guild.displayName,
          discordLink: guild.discordLink
            ? {
                discordGuildId: guild.discordLink.discord_guild_id,
                invitedWithCode: guild.discordLink.invited_with_code,
                linkedAt: guild.discordLink.linked_at,
                linkedByUserId: guild.discordLink.linked_by_user_id
              }
            : null,
          invites: (guild.invites ?? []).map(mapInvite)
        })
      )

      setDiscordLinks(guildRecords)
      const clusterInviteRecords: ClusterInvite[] = (
        payload.data?.clusterInvites ?? []
      ).map(mapInvite)
      setClusterInvites(clusterInviteRecords)
    } catch (error) {
      if (request === requests.current.discord)
        setDiscordLinksError(extractErrorMessage(error))
    } finally {
      if (request === requests.current.discord) setDiscordLinksLoading(false)
    }
  }, [clusterCode])

  useEffect(() => {
    const current = requests.current
    void fetchGuilds()
    void fetchClusterId()
    void fetchDiscordLinks()
    return () => {
      current.directory++
      current.discord++
    }
  }, [fetchGuilds, fetchClusterId, fetchDiscordLinks])

  return {
    guilds,
    loading,
    guildLoadFailed,
    clusterLoadFailed,
    fetchClusterId,
    clusterId,
    currentUserDisplayName: contextDisplayName,
    discordLinks,
    discordLinksLoading,
    discordLinksError,
    clusterInvites,
    setGuilds,
    fetchGuilds,
    fetchDiscordLinks,
    setDiscordLinksError
  }
}
