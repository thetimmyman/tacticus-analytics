/**
 * Who hosts an external replay, and its stable id there. `source_system` says
 * which index listed it; this key says where the recording lives. Two hosts never
 * share a key. To add a host: one HOSTS entry plus the `external_key` CHECKs.
 */
export type ExternalReplayProvider = 'youtube' | 'raidman'

export interface ExternalReplayIdentity {
  provider: ExternalReplayProvider
  id: string
  /** `<provider>:<id>`, stored as `external_key`. */
  key: string
  /** The one link we store and open. */
  url: string
}

interface ReplayHost {
  label: string
  idPattern: RegExp
  idFromUrl(url: URL): string | null
  canonicalUrl(id: string): string
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'www.youtube-nocookie.com'
])

const HOSTS: Record<ExternalReplayProvider, ReplayHost> = {
  youtube: {
    label: 'YouTube',
    idPattern: /^[A-Za-z0-9_-]{11}$/,
    idFromUrl(url) {
      if (url.hostname === 'youtu.be') return url.pathname.split('/')[1] ?? null
      if (!YOUTUBE_HOSTS.has(url.hostname)) return null
      const path = /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)
      return path?.[1] ?? url.searchParams.get('v')
    },
    canonicalUrl: (id) => `https://www.youtube.com/watch?v=${id}`
  },
  raidman: {
    label: 'Raidman',
    idPattern: /^[0-9a-f]{64}$/,
    idFromUrl(url) {
      if (url.hostname !== 'tacticus-raidman.com') return null
      // Only the public path: any other Raidman link may need a sign-in.
      const path = /^\/public\/replays\/([^/]+)\/?$/.exec(url.pathname)
      return path?.[1]?.toLowerCase() ?? null
    },
    canonicalUrl: (id) => `https://tacticus-raidman.com/public/replays/${id}`
  }
}

export const EXTERNAL_REPLAY_PROVIDERS = Object.keys(
  HOSTS
) as ExternalReplayProvider[]

const identity = (
  provider: ExternalReplayProvider,
  id: string
): ExternalReplayIdentity => ({
  provider,
  id,
  key: `${provider}:${id}`,
  url: HOSTS[provider].canonicalUrl(id)
})

export function identifyExternalReplay(
  link: string | null | undefined
): ExternalReplayIdentity | null {
  let url: URL
  try {
    url = new URL((link ?? '').trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  for (const provider of EXTERNAL_REPLAY_PROVIDERS) {
    const id = HOSTS[provider].idFromUrl(url)
    if (id && HOSTS[provider].idPattern.test(id)) return identity(provider, id)
  }
  return null
}

export function parseExternalReplayKey(
  key: string | null | undefined
): ExternalReplayIdentity | null {
  const match = /^([a-z]+):(.+)$/.exec(key ?? '')
  const provider = EXTERNAL_REPLAY_PROVIDERS.find((name) => name === match?.[1])
  const id = match?.[2] ?? ''
  return provider && HOSTS[provider].idPattern.test(id)
    ? identity(provider, id)
    : null
}

export const externalReplayHostLabel = (
  provider: ExternalReplayProvider
): string => HOSTS[provider].label

/** `boss_playbook_replays.video_type`: only YouTube can be embedded. */
export const externalVideoType = (
  provider: ExternalReplayProvider
): 'youtube' | 'external' => (provider === 'youtube' ? 'youtube' : 'external')
