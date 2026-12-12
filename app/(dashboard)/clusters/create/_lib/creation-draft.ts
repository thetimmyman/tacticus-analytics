import type { ClusterData, FoundingGuildDraft } from './cluster-types'
import { validateDiscordWebhookUrl } from '@/app/lib/webhooks/validate-url'

export function newCluster(): ClusterData {
  return {
    clusterCode: '',
    displayName: '',
    tagline: '',
    description: '',
    timezone: 'UTC',
    primaryLanguage: 'en',
    primaryColor: '#DC143C', // Horus Heresy Crimson
    secondaryColor: '#FFD700', // Horus Heresy Gold
    accentColor: '#FF6347', // Horus Heresy Tomato Red
    logoUrl: '',
    bannerUrl: '',
    discordServerId: '',
    discordInviteUrl: '',
    discordWebhookUrl: '',
    maxGuilds: 10,
    tokenOffenderThreshold: 10,
    tokenAbuserThreshold: 15,
    setupMethod: 'direct',
    generateInviteCode: false,
    foundingGuilds: []
  }
}

// Review and submission use exactly the same selection. Keep inactive drafts local
// so a leader can go back without sending the contents of a skipped step.
export function creationRequest(
  draft: ClusterData,
  skipBranding: boolean,
  skipDiscord: boolean
): ClusterData {
  const { primaryColor, secondaryColor, accentColor, logoUrl, bannerUrl } =
    newCluster()
  const invites = draft.setupMethod === 'invite_code'
  return {
    ...draft,
    displayName: draft.displayName.trim(),
    ...(skipBranding
      ? { primaryColor, secondaryColor, accentColor, logoUrl, bannerUrl }
      : {}),
    ...(skipDiscord
      ? { discordServerId: '', discordInviteUrl: '', discordWebhookUrl: '' }
      : {}),
    generateInviteCode: invites,
    foundingGuilds: invites ? [] : draft.foundingGuilds
  }
}

export function foundingGuildIssue(
  data: ClusterData,
  draft: FoundingGuildDraft
) {
  if (!draft.guildCode.trim() || !draft.displayName.trim())
    return 'Enter a guild code and name.'
  if (
    data.foundingGuilds.some(
      (g) =>
        g.guildCode.trim().toUpperCase() ===
        draft.guildCode.trim().toUpperCase()
    )
  )
    return 'That guild is already on the list.'
  if (data.foundingGuilds.length >= 10)
    return 'You can add up to 10 guilds during setup.'
  if (data.foundingGuilds.length >= data.maxGuilds)
    return 'This list is at capacity. Go back to increase the maximum.'
  return null
}

function validLink(raw: string) {
  try {
    return ['https:', 'http:'].includes(new URL(raw).protocol)
  } catch {
    return false
  }
}

export function stepErrors(
  data: ClusterData,
  step: number,
  pendingGuild: boolean
) {
  const errors: Record<string, string> = {}
  if (step === 1) {
    if (!data.clusterCode) errors.clusterCode = 'Cluster code is required'
    else if (!/^[A-Z0-9]{2,10}$/.test(data.clusterCode))
      errors.clusterCode = 'Use 2–10 uppercase letters or numbers.'
    if (!data.displayName.trim())
      errors.displayName = 'Display name is required'
  }
  if (step === 2) {
    for (const id of [
      'primaryColor',
      'secondaryColor',
      'accentColor'
    ] as const) {
      if (!/^#[\da-f]{6}$/i.test(data[id]))
        errors[id] = 'Enter a six-digit hex color, such as #2468AF.'
    }
    for (const id of ['logoUrl', 'bannerUrl'] as const) {
      if (data[id] && !validLink(data[id]))
        errors[id] = 'Enter a full web address or leave this blank.'
    }
  }
  if (step === 3) {
    if (
      data.discordInviteUrl &&
      (!validLink(data.discordInviteUrl) ||
        !data.discordInviteUrl.toLowerCase().includes('discord'))
    )
      errors.discordInviteUrl = 'Enter a full Discord invite URL.'
    if (
      data.discordWebhookUrl &&
      !validateDiscordWebhookUrl(data.discordWebhookUrl).ok
    )
      errors.discordWebhookUrl =
        'Paste a webhook URL from your Discord channel settings.'
  }
  if (step === 4) {
    if (
      !Number.isInteger(data.maxGuilds) ||
      data.maxGuilds < 1 ||
      data.maxGuilds > 100
    )
      errors.maxGuilds = 'Choose a whole number from 1 to 100.'
    for (const id of [
      'tokenOffenderThreshold',
      'tokenAbuserThreshold'
    ] as const)
      if (!Number.isInteger(data[id]) || data[id] < 1 || data[id] > 30)
        errors[id] = 'Choose a whole number from 1 to 30.'
  }
  if (step === 5 && data.setupMethod === 'direct') {
    if (data.foundingGuilds.length > Math.min(data.maxGuilds, 10))
      errors.setupMethod = 'Remove guilds to fit the selected capacity.'
    if (pendingGuild)
      errors.guildCode = 'Add or clear this guild before continuing.'
  }
  return errors
}
