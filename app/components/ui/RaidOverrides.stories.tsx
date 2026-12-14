import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { RaidConfigPanel } from '@/app/(dashboard)/admin/raid-config/RaidConfigPanel'

const meta: Meta = {
  title: 'UI/Raid overrides',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/admin/raid-config' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
const stages = ['L1', 'L2', 'L3', 'L4', 'L5', 'M1', 'M2', 'M3', 'M4', 'M5']
const baseline = {
  firstPassSequence: stages,
  loopSequence: stages.slice(3),
  loopStartStage: 'L4',
  gameVersion: '1.42'
}
function exampleRow(version: string, active: boolean, start: number) {
  return {
    id: 'example-' + version,
    game_version: version,
    scope: 'SAMPLE',
    is_active: active,
    updated_at: '2026-05-01T12:00:00Z',
    first_pass_sequence: stages,
    loop_sequence: stages.slice(start),
    loop_start_stage: stages[start]
  }
}
function example(
  mode:
    | 'current'
    | 'empty'
    | 'recover'
    | 'changed'
    | 'invalid'
    | 'missing'
    | 'failed'
    | 'unconfirmed'
): Story {
  return {
    beforeEach: () => {
      const original = window.fetch
      let read = 0
      let rows = [exampleRow('1.41', true, 1), exampleRow('1.42', false, 4)]
      window.fetch = async (input, init) => {
        const path = new URL(
          input instanceof Request ? input.url : String(input),
          location.origin
        ).pathname
        if (path === '/api/admin/progression-config') {
          if (init?.method === 'PUT') {
            if (mode === 'failed') return Response.json({}, { status: 409 })
            const { id, is_active: active } = JSON.parse(String(init.body))
            if (mode !== 'unconfirmed')
              rows = rows.map((row) => ({
                ...row,
                is_active: row.id === id && active
              }))
            return Response.json({ success: true })
          }
          read++
          if (mode === 'recover' && read === 1)
            return Response.json({}, { status: 503 })
          if (mode === 'changed' && read === 2)
            rows = [exampleRow('1.45', true, 2), exampleRow('1.42', false, 4)]
          if (mode === 'empty' || mode === 'missing')
            return Response.json({ configs: [] })
          if (mode === 'invalid')
            return Response.json({
              configs: [
                { ...exampleRow('1.43', false, 3), loop_start_stage: 'L1' },
                {
                  ...exampleRow('1.44', false, 4),
                  scope: '00000000-0000-4000-8000-000000000001',
                  guild_label: null
                }
              ]
            })
          return Response.json({ configs: rows })
        }
        if (path.startsWith('/api/')) return Response.json({})
        return original(input, init)
      }
      return () => {
        window.fetch = original
      }
    },
    render: () => (
      <ExampleShell role="leader" appAdmin>
        <RaidConfigPanel
          season={112}
          baseline={mode === 'missing' ? null : baseline}
          assumed={mode === 'invalid'}
        />
      </ExampleShell>
    )
  }
}
export const Current = example('current')
export const Empty = example('empty')
export const Missing = example('missing')
export const Invalid = example('invalid')
export const Changed = example('changed')
export const Recover = example('recover')
export const Failed = example('failed')
export const Unconfirmed = example('unconfirmed')
