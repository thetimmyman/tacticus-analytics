interface Theme {
  primary: string
  accent: string
  heraldry?: string
}
interface Media {
  logo_url?: string | null
  banner_url?: string | null
}
export interface GuildStyle {
  primary: string
  accent: string
  emblem?: string
  crestLayout?: 'logo' | 'shield'
  logo?: string
  banner?: string
  fallbackLogo?: string
}

const standards = [
  ['#168fb5', '#ffc765'],
  ['#ab3051', '#ffce7d'],
  ['#108e78', '#fff1be'],
  ['#724bc1', '#8cedfb'],
  ['#2674dc', '#fbc980'],
  ['#b95424', '#ffd89b'],
  ['#ad398f', '#9fffe5'],
  ['#657d32', '#ffda88'],
  ['#166c89', '#94f6c2'],
  ['#864762', '#fbb8a3'],
  ['#515e89', '#f6d17b'],
  ['#007c76', '#f0be75']
] as const

function color(value: string | undefined, fallback: string) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

// Guilds can also save a public icon link. Keep these origins and paths
// specific to logos. Images are decoded with anonymous CORS in the browser.
function isGuildIcon(url: URL) {
  if (url.origin === 'https://cdn.discordapp.com') {
    return (
      /^\/icons\/\d+\/[a-z0-9_]+\.(?:png|jpe?g|webp|gif)$/i.test(
        url.pathname
      ) ||
      /^\/attachments\/\d+\/\d+\/[^/]+\.(?:png|jpe?g|webp|gif)$/i.test(
        url.pathname
      )
    )
  }
  return (
    /^encrypted-tbn[0-3]\.gstatic\.com$/.test(url.host) &&
    url.pathname === '/images' &&
    url.searchParams.get('q')?.startsWith('tbn:')
  )
}

function imageUrl(
  value: string | null | undefined,
  base: string | undefined,
  kind: 'logo' | 'banner'
) {
  if (!base || !value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password)
      return undefined
    if (kind === 'logo' && isGuildIcon(url)) return url.href
    if (
      url.origin === new URL(base).origin &&
      url.pathname.startsWith('/storage/v1/object/public/')
    )
      return url.href
    return undefined
  } catch {
    return undefined
  }
}

export function guildStyle(
  code: string,
  theme?: Theme,
  media?: Media | null,
  origin?: string
): GuildStyle {
  const seed = Array.from(code).reduce(
    (n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0,
    0
  )
  const [primary, accent] = standards[seed % standards.length]!
  return {
    primary: color(theme?.primary, primary),
    accent: color(theme?.accent, accent),
    emblem: theme?.heraldry,
    logo: imageUrl(media?.logo_url, origin, 'logo'),
    banner: imageUrl(media?.banner_url, origin, 'banner')
  }
}

export function monogram(name: string) {
  const words =
    name
      .replace(/^\s*(?:「[^」]+」|\[[^\]]+\])\s*/u, '')
      .toUpperCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((w) => Array.from(w)[0])
      : Array.from(words[0] ?? '').slice(0, 2)
  return letters.join('') || '✦'
}

function channels(hex: string) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}
function mix(from: string, to: string, portion: number) {
  const end = channels(to)
  return (
    '#' +
    channels(from)
      .map((v, i) =>
        Math.round(v + (end[i]! - v) * portion)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
function highlight(hex: string) {
  const [r, g, b] = channels(hex)
  const brightness = r! * 0.21 + g! * 0.72 + b! * 0.07
  return brightness > 182
    ? hex
    : mix(hex, '#ffffff', (182 - brightness) / (255 - brightness))
}

// Dark surfaces and legible highlights even with white or nearly black livery.
// Keep the palette local to a render so guilds can't repaint one another.
export function palette({ primary, accent }: GuildStyle) {
  const base = mix('#060a13', primary, 0.065)
  return {
    base,
    primary,
    trim: highlight(accent),
    light: highlight(primary),
    panel: mix('#111722', primary, 0.14),
    stripe: mix('#0c111c', primary, 0.09),
    wash: mix('#0b1020', primary, 0.34),
    rule: mix('#344154', primary, 0.32),
    inset: mix(base, accent, 0.15)
  }
}
export type Palette = ReturnType<typeof palette>
