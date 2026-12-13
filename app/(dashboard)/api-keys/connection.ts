export interface GuildConfig {
  id: number
  guild_code: string
  display_name: string
  has_api_key: boolean | null
  api_key_is_valid: boolean | null
  enabled: boolean | null
  auto_sync_enabled?: boolean | null
  last_successful_sync?: string | null
  api_key_last_validated: string | null
}

export type RequestKind = 'save' | 'replace' | 'remove'
export type ConnectionResult =
  | { ok: false; message: string }
  | { ok: true; message: string; config: GuildConfig }

type Reply = {
  success?: boolean
  verified_at?: string
  removed?: boolean
  details?: { validated?: boolean; syncTriggered?: boolean }
  error?: string | { message?: string }
}

export const uncertain =
  'We couldn’t confirm the change. Reload the page to check the connection before trying again.'

function failure(status: number, error: Reply['error'], action: RequestKind) {
  const reason = typeof error === 'string' ? error : error?.message
  // Show known outcomes in our own words. Arbitrary service text and entered
  // values never belong in a result banner.
  if (status === 401) return 'Sign in again to manage this connection.'
  if (status === 403)
    return 'You don’t have permission to make this change. Refresh your guild profile.'
  if (status === 429)
    return 'Too many attempts. Wait a little before trying again.'
  if (status >= 500) return uncertain
  if (action === 'remove')
    return 'The key could not be removed. Refresh the guild status and try again.'
  switch (reason) {
    case 'API key belongs to a different guild':
      return 'API key belongs to a different guild. Check the selected guild and enter the matching key.'
    case 'Guild identity not linked':
      return 'The guild needs a linked game identity. Ask a guild leader to check the guild settings.'
    case 'Guild not found':
      return 'Couldn’t find this guild. Reload your guild profile.'
    case 'Could not determine guild from API key':
      return 'The game could not confirm which guild this key belongs to. Check the key and try again.'
    default:
      return 'Couldn’t verify this key. Check that it belongs to this guild and try again.'
  }
}

export function validDate(value?: string | null) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? value
    : null
}

export async function updateConnection(
  config: GuildConfig,
  action: RequestKind,
  draft: string
): Promise<ConnectionResult> {
  const guild_code = config.guild_code
  if (action !== 'remove' && !draft.trim())
    return { ok: false, message: 'Enter a guild API key first.' }
  try {
    const url =
      action === 'replace'
        ? '/api/guild/replace-api-key'
        : '/api/guild/update-api-key'
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        action === 'remove'
          ? { guild_code, remove: true }
          : { guild_code, api_key: draft.trim() }
      )
    })
    const result = (await response.json().catch(() => null)) as Reply | null
    if (!response.ok)
      return {
        ok: false,
        message: failure(response.status, result?.error, action)
      }
    if (
      result?.success !== true ||
      (action === 'remove'
        ? result.removed !== true
        : result.removed || result.details?.validated === false)
    )
      return { ok: false, message: uncertain }
    if (action === 'remove')
      return {
        ok: true,
        message:
          'Guild API key removed. Automatic sync is off until a new key is saved.',
        config: {
          ...config,
          has_api_key: false,
          api_key_is_valid: null,
          api_key_last_validated: null,
          auto_sync_enabled: false
        }
      }
    const verified = validDate(result.verified_at)
    const effect =
      action === 'replace'
        ? 'The new key was verified. No immediate sync was requested.'
        : result.details?.syncTriggered === true
          ? 'A guild sync was requested.'
          : 'No immediate sync was confirmed.'
    return {
      ok: true,
      message: 'API key updated successfully. ' + effect,
      config: {
        ...config,
        has_api_key: true,
        api_key_is_valid: true,
        api_key_last_validated: verified,
        auto_sync_enabled: true
      }
    }
  } catch {
    return { ok: false, message: uncertain }
  }
}
