import { describe, expect, it } from 'vitest'
import {
  externalVideoType,
  identifyExternalReplay,
  parseExternalReplayKey
} from '@/app/lib/guild-ops/external-replay-identity'

const HASH = '0123456789abcdef'.repeat(4)

describe('identifyExternalReplay', () => {
  it.each([
    'https://www.youtube.com/watch?v=pS0D8UQ_kv4',
    'https://www.youtube.com/watch?t=9&v=pS0D8UQ_kv4',
    'https://m.youtube.com/watch?v=pS0D8UQ_kv4',
    'https://youtu.be/pS0D8UQ_kv4?si=x',
    'https://www.youtube.com/shorts/pS0D8UQ_kv4',
    'https://www.youtube.com/live/pS0D8UQ_kv4',
    ' https://www.youtube.com/embed/pS0D8UQ_kv4 '
  ])('reads one YouTube video from %s', (link) => {
    expect(identifyExternalReplay(link)).toEqual({
      provider: 'youtube',
      id: 'pS0D8UQ_kv4',
      key: 'youtube:pS0D8UQ_kv4',
      url: 'https://www.youtube.com/watch?v=pS0D8UQ_kv4'
    })
  })

  it('reads a public Raidman recording, whatever the case or trailing slash', () => {
    const expected = {
      provider: 'raidman',
      id: HASH,
      key: `raidman:${HASH}`,
      url: `https://tacticus-raidman.com/public/replays/${HASH}`
    }
    for (const id of [HASH, HASH.toUpperCase(), `${HASH}/`, `${HASH}?x=1`]) {
      expect(
        identifyExternalReplay(
          `https://tacticus-raidman.com/public/replays/${id}`
        )
      ).toEqual(expected)
    }
  })

  it.each([
    null,
    '',
    'not a link',
    'javascript:alert(1)',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=pS0D8UQ_kv4toolong',
    'https://example.com/watch?v=pS0D8UQ_kv4',
    'https://youtube.com.example.com/watch?v=pS0D8UQ_kv4',
    `https://tacticus-raidman.com/public/replays/${HASH.slice(1)}`,
    // Not the public path, so it may need a sign-in.
    `https://tacticus-raidman.com/replays/${HASH}`,
    `https://tacticus-raidman.com/public/replays/${HASH}/edit`,
    `https://tacticus-raidman.com.example.com/public/replays/${HASH}`
  ])('refuses %s', (link) => {
    expect(identifyExternalReplay(link)).toBeNull()
  })
})

describe('parseExternalReplayKey', () => {
  it('round-trips a key and refuses anything else', () => {
    for (const key of ['youtube:pS0D8UQ_kv4', `raidman:${HASH}`]) {
      expect(parseExternalReplayKey(key)?.key).toBe(key)
    }
    for (const key of [
      null,
      '',
      'pS0D8UQ_kv4',
      'vimeo:123',
      'constructor:pS0D8UQ_kv4',
      `youtube:${HASH}`,
      'raidman:pS0D8UQ_kv4'
    ]) {
      expect(parseExternalReplayKey(key)).toBeNull()
    }
  })
})

it('embeds YouTube only', () => {
  expect(externalVideoType('youtube')).toBe('youtube')
  expect(externalVideoType('raidman')).toBe('external')
})
