import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import {
  accessNotice,
  signInNotice,
  missingPage
} from '@/app/components/error/recovery'
import UnauthorizedPage from '@/app/(public)/unauthorized/page'
import NotFound from '@/app/not-found'
import BossNotFound from '@/app/(dashboard)/boss-playbooks/[bossId]/not-found'

function destination(name: string, path: string) {
  expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(path)
}

describe('Recovery links', () => {
  it('identifies a missing page and offers a reference and useful alternatives', () => {
    render(<NotFound />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Page not found'
    )
    expect(screen.getByText('404')).toBeTruthy()
    destination('Go home', '/')
    destination('Explore guilds', '/explore')
    destination('Find a missing page', '/faq#missing-page')
  })
  it('keeps a missing playbook in the library workflow', () => {
    render(<BossNotFound />)
    destination('All playbooks', '/boss-playbooks')
  })
  it('provides an in-place retry, contextual help and an optional reference', () => {
    const retry = vi.fn()
    render(
      <RecoveryPanel
        notice={missingPage}
        retry={retry}
        reference="example-code"
      >
        <p>Extra context</p>
      </RecoveryPanel>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Extra context')).toBeTruthy()
    expect(screen.getByText('example-code')).toBeTruthy()
    destination('Go home', '/')
  })
  it('tells the visitor about both ranks and preserves dashboard and login actions', async () => {
    render(
      await UnauthorizedPage({
        searchParams: Promise.resolve({
          required: 'officer',
          current: 'Member'
        })
      })
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Officer access required'
    )
    expect(screen.getByText(/Current role: Member/)).toBeTruthy()
    destination('Go to dashboard', '/dashboard')
    destination('Log in', '/auth/login')
    destination('Check guild roles', '/faq#access-levels')
  })
  it('distinguishes the cluster restriction and accepts a literal percent sign', async () => {
    render(
      await UnauthorizedPage({
        searchParams: Promise.resolve({
          reason: 'cluster-only',
          cluster: 'Example 100%',
          feature: 'Shared reports'
        })
      })
    )
    expect(screen.getByText(/Shared reports.*Example 100%/)).toBeTruthy()
    destination('Check page access', '/faq#missing-page')
  })
  it('uses common role names and a fallback for inconsistent or unknown parameters', () => {
    expect(accessNotice({ required: 'Leader' }).title).toBe(
      'Leader access required'
    )
    expect(accessNotice({ required: 'member' }).title).toBe(
      'Membership required'
    )
    expect(accessNotice({ required: ['unknown', 'leader'] }).title).toBe(
      'Page access restricted'
    )
    expect(accessNotice({ required: 'example' }).title).toBe(
      'Page access restricted'
    )
    expect(
      accessNotice({ required: 'officer', error: 'role_check_failed' }).primary
        .href
    ).toBe('/auth/login')
  })
  it('keeps sign-in messages specific without reflecting the input or provider error', () => {
    expect(signInNotice('access_denied').title).toBe('Sign-in cancelled')
    expect(signInNotice('link_expired').title).toBe('This link has expired')
    expect(signInNotice('session_exchange', 'Already been used').title).toBe(
      'This link has expired'
    )
    expect(
      signInNotice('session_exchange', 'Identity already linked', 'discord')
        .message
    ).toContain('Discord')
    expect(
      signInNotice('session_exchange', 'Identity already linked', 'google')
        .message
    ).toContain('Google')
    expect(signInNotice('membership_lookup_failed').help?.href).toBe('/status')
    for (const code of [
      'no_code',
      'proxy_error',
      'unexpected',
      'session_exchange',
      'example-note'
    ]) {
      const message = signInNotice(code, 'example-note', 'example-note')
      expect(JSON.stringify(message)).not.toContain('example-note')
    }
  })
})
