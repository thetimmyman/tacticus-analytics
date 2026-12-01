import { describe, expect, it } from 'vitest'
import {
  isSectionActive,
  resolveActiveSection
} from '@/app/components/navigation/section-active'
import type { WorkspaceSection } from '@/app/components/navigation/workspaces'

const reports: WorkspaceSection = { href: '/wars', label: 'Reports' }
const lineups: WorkspaceSection = {
  href: '/wars/lineups/offense',
  label: 'Lineups',
  activePrefix: '/wars/lineups'
}
const war: WorkspaceSection = { href: '/war', label: 'War' }
const external: WorkspaceSection = {
  href: 'https://example.invalid/',
  label: 'Elsewhere',
  external: true
}

describe('section active state', () => {
  it('matches the section path and anything beneath it', () => {
    expect(isSectionActive('/wars', reports)).toBe(true)
    expect(isSectionActive('/wars/abc/guild', reports)).toBe(true)
  })

  it('stops at a path boundary', () => {
    expect(isSectionActive('/war-tracking', war)).toBe(false)
    expect(isSectionActive('/warfare', war)).toBe(false)
  })

  it('uses the active prefix instead of the href when one is set', () => {
    expect(isSectionActive('/wars/lineups/defense', lineups)).toBe(true)
    expect(isSectionActive('/wars/cores/offense', lineups)).toBe(false)
  })

  it('never marks an external destination current', () => {
    expect(isSectionActive('/https:', external)).toBe(false)
  })

  it('lets the most specific section carry the state alone', () => {
    const sections = [reports, lineups]
    expect(resolveActiveSection('/wars/lineups/offense', sections)).toBe(
      lineups
    )
    expect(resolveActiveSection('/wars/abc', sections)).toBe(reports)
    expect(resolveActiveSection('/home', sections)).toBeNull()
  })
})
