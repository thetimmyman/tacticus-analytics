import { describe, it, expect } from 'vitest'
import {
  consentPath,
  displayHost,
  loginPathFor,
  parseAuthorizationId,
  safeRedirectTarget
} from '@/app/lib/oauth/consent'

describe('OAuth consent helpers', () => {
  it('accepts only opaque authorization ids', () => {
    expect(parseAuthorizationId('abc123_DEF-9')).toBe('abc123_DEF-9')
    expect(parseAuthorizationId('../etc')).toBeNull()
    expect(parseAuthorizationId('a b')).toBeNull()
    expect(parseAuthorizationId('x'.repeat(129))).toBeNull()
    expect(parseAuthorizationId(null)).toBeNull()
  })

  it('returns to the consent page after sign-in', () => {
    expect(loginPathFor(consentPath('abc'))).toBe(
      '/auth/login?redirectTo=%2Foauth%2Fconsent%3Fauthorization_id%3Dabc'
    )
  })

  it('shows the host the app returns to', () => {
    expect(displayHost('https://app.example.test/callback?x=1')).toBe(
      'app.example.test'
    )
    expect(displayHost('http://127.0.0.1:8765/cb')).toBe('127.0.0.1:8765')
    expect(displayHost('not a url')).toBe('an unknown address')
  })

  it('refuses script and data redirect targets', () => {
    expect(safeRedirectTarget('https://app.example.test/cb?code=1')).toBe(
      'https://app.example.test/cb?code=1'
    )
    expect(safeRedirectTarget('javascript:alert(1)')).toBeNull()
    expect(safeRedirectTarget('data:text/html,hi')).toBeNull()
    expect(safeRedirectTarget('VBScript:msgbox(1)')).toBeNull()
    expect(safeRedirectTarget('file:///etc/passwd')).toBeNull()
    expect(safeRedirectTarget('example-app://callback?code=1')).toBe(
      'example-app://callback?code=1'
    )
    expect(safeRedirectTarget(undefined)).toBeNull()
  })
})
