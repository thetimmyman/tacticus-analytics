import { describe, it, expect } from 'vitest'
import {
  inspectWarInput,
  prepareImport,
  importOutcome,
  reviewDownload
} from '@/app/(dashboard)/wars/_components/war-import'
import { WAR_IMPORT_LIMITS } from '@/app/lib/war/import-schema'

const match = {
  war_id: 'example-war',
  opponent_guild_name: 'Example Guild',
  war_status: 'completed'
}
const zone = {
  zone_type: 'Trenches1',
  zone_number: 1,
  zone_status: 'completed'
}
const attempt = {
  player_id: 'example-member',
  player_name: 'Example',
  attempt_number: 1,
  attempt_status: 'success'
}
const roster = {
  eventResults: [{ eventResponseData: { guildWarStatus: { members: [{}] } } }]
}
const battle = { eventResults: [{ eventResponseData: { activityLogs: [{}] } }] }
const archive = {
  wars: [
    {
      ...match,
      zones: [{ ...zone, attempts: [attempt] }],
      participation: [{ user_id: 'example-member' }]
    },
    { ...match, war_id: 'example-next' }
  ]
}
const check = (value: unknown) => inspectWarInput(JSON.stringify(value))

describe('Manual report review', () => {
  it('counts only validated wars, zones, attempts and participation entries', () => {
    const review = check(archive)
    expect(review).toMatchObject({
      kind: 'archive',
      counts: { wars: 2, zones: 1, attempts: 1, participation: 1 }
    })
    const send = prepareImport('EXAMPLE', review, '3', '1')
    expect(send.body).toBeTruthy()
    expect(JSON.parse(send.body!)).not.toHaveProperty('overrides')
    expect(JSON.parse(send.body!).guild_code).toBe('EXAMPLE')
  })
  it.each([
    [null, /recognized|war report/i],
    [{}, /recognized|war report/i],
    [{ wars: [] }, /no wars/i],
    [{ wars: [null] }, /war 1/i],
    [{ wars: [{ ...match, war_status: 'bad' }] }, /war_status/i],
    [{ wars: [{ ...match, zones: [null] }] }, /war 1.*zone 1/i],
    [
      { wars: [{ ...match, zones: [{ ...zone, attempts: [attempt, null] }] }] },
      /attempt 2/i
    ],
    [
      {
        wars: [
          { ...match, zones: [{ ...zone, attempts: Array(51).fill(attempt) }] }
        ]
      },
      /50 attempts/i
    ],
    [{ wars: Array(51).fill(match) }, /50 wars/i]
  ] as const)(
    'handles incorrect records without crashing %#',
    (data, reason) => {
      const problem = check(data)
      expect(problem).toMatchObject({
        kind: 'error',
        error: expect.stringMatching(reason)
      })
      expect(prepareImport('EXAMPLE', problem, '', '').body).toBeFalsy()
    }
  )
  it('identifies both kinds of raw response and applies both overrides', () => {
    const result = check([roster, battle])
    expect(result).toMatchObject({
      kind: 'raw',
      warResponses: 1,
      statusResponses: 1
    })
    expect(
      JSON.parse(prepareImport('EXAMPLE', result, '34', '2').body!)
    ).toEqual({
      guild_code: 'EXAMPLE',
      data: [roster, battle],
      overrides: { war_season: 34, war_number: 2 }
    })
    expect(
      JSON.parse(prepareImport('EXAMPLE', check(roster), '34', '2').body!)
    ).not.toHaveProperty('overrides')
    expect(
      JSON.parse(prepareImport('EXAMPLE', check(battle), '', '').body!)
    ).not.toHaveProperty('overrides')
  })
  it.each([
    ['2.3', ''],
    ['0', ''],
    ['501', ''],
    ['2e1', ''],
    ['', '7']
  ])('checks raw overrides %s %s', (season, number) => {
    const request = prepareImport('EXAMPLE', check(battle), season, number)
    expect(request.body).toBeFalsy()
    expect(request.error).toBeTruthy()
  })
  it('checks bytes including the guild and overrides', () => {
    const data = {
      ...battle,
      more: 'é'.repeat(WAR_IMPORT_LIMITS.maxBytes / 2 - 56)
    }
    expect(new TextEncoder().encode(JSON.stringify(data)).length).toBeLessThan(
      WAR_IMPORT_LIMITS.maxBytes
    )
    expect(prepareImport('EXAMPLE', check(data), '20', '1').error).toMatch(
      /10 MB/i
    )
  })
  it('keeps an archive available even when a particular zone is too large for the importer', () => {
    const data = {
      wars: [
        { ...match, zones: [{ ...zone, attempts: Array(51).fill(attempt) }] }
      ]
    }
    expect(reviewDownload('EXAMPLE', data)).toMatchObject({
      wars: 1,
      warning: expect.stringMatching(/50 attempts/i)
    })
    expect(reviewDownload('EXAMPLE', archive)).toMatchObject({
      wars: 2,
      warning: null
    })
    expect(reviewDownload('EXAMPLE', { wars: [] })).toMatchObject({ wars: 0 })
    expect(reviewDownload('EXAMPLE', { success: true })).toBeNull()
  })
  it.each([
    '{}',
    'null',
    '<html>failure</html>',
    JSON.stringify({ success: 'true' }),
    JSON.stringify({ error: '<html>failure</html>' })
  ])('never treats an unconfirmed import as saved %#', (value) => {
    const result = importOutcome(true, value)
    expect(result.success).toBe(false)
    expect(result.message).not.toContain('html')
  })
  it('surfaces a partial import without exposing database messages', () => {
    const result = importOutcome(
      true,
      JSON.stringify({
        success: false,
        counts: {
          wars: 2,
          zones: 0,
          attempts: 0,
          participation: 0,
          errors: ['example detail']
        },
        message: 'One row failed.'
      })
    )
    expect(result).toMatchObject({
      success: false,
      counts: { wars: 2 },
      message: 'One row failed.'
    })
    expect(JSON.stringify(result)).not.toContain('example detail')
  })
})
