import { describe, expect, it } from 'vitest'
import {
  draftFrom,
  patchFor,
  teamMove,
  confirmedSave
} from '@/app/(dashboard)/profile/edit/profile-draft'
const saved = draftFrom(
  {
    timezone: 'UTC',
    discord_username: 'Example',
    tacticus_share_url: 'https://example.invalid/profile',
    primary_team: 'Mechanical',
    secondary_team: 'Other',
    tertiary_team: 'Earlier name'
  },
  'light'
)
describe('profile preferences', () => {
  it('does not write unedited settings or Discord-managed fields', () => {
    expect(patchFor(saved, saved, false)).toEqual({})
    expect(
      patchFor(
        saved,
        { ...saved, discord_username: 'Different', timezone: 'Asia/Tokyo' },
        true
      )
    ).toEqual({ timezone: 'Asia/Tokyo' })
  })
  it('clears optional fields explicitly without touching other choices', () => {
    expect(
      patchFor(
        saved,
        {
          ...saved,
          discord_username: '  ',
          tacticus_share_url: '',
          primary_team: ''
        },
        false
      )
    ).toEqual({
      discord_username: null,
      tacticus_share_url: null,
      primary_team: null
    })
  })
  it('orders preferences without losing a stored team absent from the current list', () => {
    const next = teamMove(saved, 2, -1)
    expect(patchFor(saved, next, false)).toEqual({
      secondary_team: 'Earlier name',
      tertiary_team: 'Other'
    })
    expect(teamMove(next, 1, 1)).toEqual(saved)
    expect(teamMove(saved, 0, -1)).toEqual(saved)
  })
  it('only confirms one current row with every requested field', () => {
    const edit = { discord_username: null, timezone: 'UTC' }
    expect(confirmedSave([], edit)).toBe(false)
    expect(confirmedSave([{ timezone: 'UTC' }], edit)).toBe(false)
    expect(confirmedSave([{ ...edit, timezone: 'Asia/Tokyo' }], edit)).toBe(
      false
    )
    expect(confirmedSave([edit, edit], edit)).toBe(false)
    expect(confirmedSave([edit], edit)).toBe(true)
  })
})
