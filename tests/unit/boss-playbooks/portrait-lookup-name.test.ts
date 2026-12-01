import { describe, expect, it } from 'vitest'
import { portraitLookupNameForEncounter } from '@/app/(dashboard)/boss-playbooks/seasonal-hub-utils/resolve'
import { resolveBossAssetPath } from '@/app/lib/resolvers/boss-assets'

const UNRESOLVABLE = 'no-such-portrait-asset'

describe('portraitLookupNameForEncounter', () => {
  it('uses fixtures that behave as assumed', () => {
    expect(resolveBossAssetPath(UNRESOLVABLE, 'portrait')).toBeNull()
    expect(resolveBossAssetPath('Ghazghkull', 'portrait')).not.toBeNull()
  })

  it('keeps a mapped asset slug that resolves to a portrait', () => {
    expect(
      portraitLookupNameForEncounter({
        bossType: 'SilentKing',
        encounterIndex: 1,
        mappedAssetSlug: 'Ghazghkull',
        mappedName: 'Some Prime',
        fallbackLookupName: 'silent-king'
      })
    ).toBe('Ghazghkull')
  })

  it('skips a mapped asset slug that resolves to nothing', () => {
    expect(
      portraitLookupNameForEncounter({
        bossType: 'Ghazghkull',
        encounterIndex: 1,
        mappedAssetSlug: UNRESOLVABLE,
        mappedName: null,
        fallbackLookupName: null
      })
    ).toBe('Ghazghkull')
  })

  it('falls back to the playbook id for a prime with no portrait of its own', () => {
    expect(
      portraitLookupNameForEncounter({
        bossType: UNRESOLVABLE,
        encounterIndex: 2,
        mappedAssetSlug: UNRESOLVABLE,
        mappedName: UNRESOLVABLE,
        fallbackLookupName: 'Ghazghkull'
      })
    ).toBe('Ghazghkull')
  })

  it('returns the mapped slug when no candidate resolves', () => {
    expect(
      portraitLookupNameForEncounter({
        bossType: UNRESOLVABLE,
        encounterIndex: 2,
        mappedAssetSlug: `${UNRESOLVABLE}-slug`,
        mappedName: null,
        fallbackLookupName: null
      })
    ).toBe(`${UNRESOLVABLE}-slug`)
  })
})
