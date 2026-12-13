import { describe, expect, it } from 'vitest'
import { getAvailableThemes } from '@/app/lib/theme-system'
import {
  themeLibrary,
  filterThemes
} from '@/app/components/theme-library/catalogue'

describe('theme library', () => {
  it('shows every available choice once and keeps new additions discoverable', () => {
    const choices = [
      ...getAvailableThemes({ role: 'member', guild_code: 'IW' }),
      { code: 'NEXT', name: 'Future palette', category: 'guild' }
    ]
    const items = themeLibrary(choices, 'IW')
    expect(items.map((i) => i.code).sort()).toEqual(
      choices.map((i) => i.code).sort()
    )
    expect(items.find((i) => i.code === 'guild')?.palette.name).toBe(
      'Iron Warriors'
    )
    expect(items.find((i) => i.code === 'visitor')).toBeUndefined()
    expect(filterThemes(items, 'all', '  future  ')).toHaveLength(1)
  })
  it('looks up a theme by title or by words in its motto within a collection', () => {
    const items = themeLibrary(getAvailableThemes(), 'dark')
    expect(filterThemes(items, 'Astartes', 'raven').map((i) => i.name)).toEqual(
      ['Raven Guard']
    )
    expect(
      filterThemes(items, 'Chaos', 'IRON WITHIN').map((i) => i.name)
    ).toContain('Iron Warriors')
    expect(filterThemes(items, 'Xenos', 'raven guard')).toEqual([])
    expect(filterThemes(items, 'all', 'thousand sons')).toHaveLength(1)
  })
})
