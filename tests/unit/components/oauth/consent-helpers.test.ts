import { describe, expect, it } from 'vitest'
import {
  describeScopes,
  displayHost,
  loginPathForConsent,
  parseAuthorizationId,
  safeClientRedirect
} from '@/app/lib/oauth/consent'
import { validateRedirectPath } from '@/app/lib/auth/redirect'

describe('consent helpers', () => {
  it('validates authorization ids', () => {
    expect(parseAuthorizationId('abc-123_DEF')).toBe('abc-123_DEF')
    expect(parseAuthorizationId(['first', 'second'])).toBe('first')
    for (const bad of [
      undefined,
      '',
      ' ',
      'a/b',
      'a?b',
      'x'.repeat(129),
      '<script>'
    ]) {
      expect(parseAuthorizationId(bad)).toBeNull()
    }
  })

  it('builds a sign-in path the login form accepts as a same-site return path', () => {
    const login = new URL(
      loginPathForConsent('abc-123'),
      'https://app.example.test'
    )
    expect(login.pathname).toBe('/auth/login')
    const back = login.searchParams.get('redirectTo')
    expect(back).toBe('/oauth/consent?authorization_id=abc-123')
    expect(validateRedirectPath(back)).toBe(back)
  })

  it('describes known scopes and keeps unknown ones visible', () => {
    expect(describeScopes('openid  email custom')).toEqual([
      { scope: 'openid', label: 'Confirm who you are' },
      { scope: 'email', label: 'See your email address' },
      { scope: 'custom', label: 'custom' }
    ])
  })

  it('refuses script-capable redirect schemes', () => {
    expect(safeClientRedirect('https://a.example.test/cb?code=1')).toBe(
      'https://a.example.test/cb?code=1'
    )
    expect(safeClientRedirect('com.example.app:/cb?code=1')).toBe(
      'com.example.app:/cb?code=1'
    )
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'vbscript:x',
      'not a url',
      undefined
    ]) {
      expect(safeClientRedirect(bad)).toBeNull()
    }
  })

  it('extracts a display host', () => {
    expect(displayHost('https://a.example.test:8443/cb')).toBe(
      'a.example.test:8443'
    )
    expect(displayHost('bad')).toBeNull()
  })
})
