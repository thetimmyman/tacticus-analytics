import { expect, it } from 'vitest'
import {
  guildStyle,
  monogram,
  palette
} from '@/app/components/season-recap/identity'

it('uses the selected guild palette and its public storage images', () => {
  const origin = 'https://media.example.test'
  const logo = origin + '/storage/v1/object/public/logos/crest.png'
  const banner = origin + '/storage/v1/object/public/banners/sky.webp'
  const style = guildStyle(
    'SAMPLE',
    { primary: '#aa1144', accent: '#ffcc44', heraldry: '☀️' },
    { logo_url: logo, banner_url: banner },
    origin
  )
  expect(style).toMatchObject({
    primary: '#aa1144',
    accent: '#ffcc44',
    emblem: '☀️',
    logo,
    banner
  })
  expect(palette(style).base).not.toEqual(palette(guildStyle('ALT')).base)
})

it('works with no saved brand or unusable settings, without leaking the guild identifier', () => {
  const a = guildStyle('SYNTHETIC-A')
  expect(a).toEqual(
    guildStyle('SYNTHETIC-A', { primary: 'bad', accent: 'url(bad)' })
  )
  expect(a).not.toEqual(guildStyle('SYNTHETIC-B'))
  expect(JSON.stringify(a)).not.toContain('SYNTHETIC')
  expect(monogram('「V」Starforge Vanguard')).toBe('SV')
  expect(monogram('Árbol')).toBe('ÁR')
  expect(monogram('🌊')).toBe('✦')
  const dim = palette(
    guildStyle('SYNTHETIC-A', { primary: '#000000', accent: '#010101' })
  )
  expect(parseInt(dim.trim.slice(1, 3), 16)).toBeGreaterThan(155)
})

it('ignores unrelated hosts, nonpublic paths and malformed media URLs', () => {
  const origin = 'https://storage.example.test'
  for (const logo_url of [
    'https://storage.example.test.alt/storage/v1/object/public/crest.png',
    origin + '/storage/v1/object/sign/crest',
    origin + '/storage/v1/object/public/../private/crest',
    'javascript:alert(0)',
    '/raw/image'
  ]) {
    expect(
      guildStyle('N', undefined, { logo_url }, origin).logo
    ).toBeUndefined()
  }
})
