import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { composeStories } from '@storybook/react-vite'

// Storybook's resolver swaps the browser data client for its fixture; do the same here.
vi.mock('@/app/lib/db/client', async () => {
  const fixture = await import('@/.storybook/fixtures/db-client')
  return fixture
})
vi.mock('next/link', () => ({
  default: ({
    children,
    href
  }: {
    children: React.ReactNode
    href: string
  }) => <a href={href}>{children}</a>
}))

import * as stories from '@/app/components/auth/TwoFactor.stories'

const composed = composeStories(stories)

function openStory(id: string) {
  window.history.replaceState(
    null,
    '',
    `/iframe.html?id=auth-two-factor--${id}`
  )
}

describe('two-factor stories', () => {
  const realFetch = window.fetch
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchSpy = vi.fn(async () => {
      throw new Error('unexpected network call from a story')
    })
    window.fetch = fetchSpy as unknown as typeof fetch
  })

  afterEach(() => {
    cleanup()
    window.fetch = realFetch
    vi.unstubAllGlobals()
  })

  it.each([
    ['challenge-wrong-code', 'ChallengeWrongCode'],
    ['challenge-expired-code', 'ChallengeExpiredCode'],
    ['challenge-locked', 'ChallengeLocked'],
    ['enrollment-scan-wrong-code', 'EnrollmentScanWrongCode']
  ] as const)(
    '%s answers its code check from the stubbed verify route',
    async (id, name) => {
      openStory(id)
      await composed[name].run()
      // No request left the page: the stub answered the code check.
      expect(fetchSpy).not.toHaveBeenCalled()
    }
  )

  it('puts the original fetch back when a story ends', async () => {
    const stub = stories.ChallengeLocked.beforeEach
    if (typeof stub !== 'function') throw new Error('story has no stub')
    const restore = await stub({} as never)

    expect(window.fetch).not.toBe(fetchSpy)
    if (typeof restore === 'function') restore()
    expect(window.fetch).toBe(fetchSpy)
  })

  it.each([
    [{ factorId: 'example-factor', code: '123456' }],
    [{ factorId: '00000000-0000-4000-8000-00000000f001', code: '12345' }],
    [{ code: '123456' }]
  ])('refuses a request the verify route would reject: %j', async (body) => {
    const stub = stories.ChallengeWrongCode.beforeEach
    if (typeof stub !== 'function') throw new Error('story has no stub')
    const restore = await stub({} as never)
    try {
      await expect(
        window.fetch('/api/auth/mfa/verify', {
          method: 'POST',
          body: JSON.stringify(body)
        })
      ).rejects.toThrow(/would reject/)
      const valid = await window.fetch('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({
          factorId: '00000000-0000-4000-8000-00000000f001',
          code: '123456'
        })
      })
      expect(valid.status).toBe(400)
      expect((await valid.json()).error.code).toBe('mfa_verification_failed')
    } finally {
      if (typeof restore === 'function') restore()
    }
  })
})
