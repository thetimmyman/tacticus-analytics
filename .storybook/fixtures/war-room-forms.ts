import type { MetaTeam } from '@/app/(dashboard)/war-room/types'
import type { PersonalTeam } from '@/app/lib/war/personal-teams'

const name = [
  'First assault',
  'Second assault',
  'Left flank',
  'Right flank',
  'Counterattack with ranged support',
  'Fast response',
  'Front guard',
  'Heavy line',
  'Center guard',
  'Spores',
  'Lightning screen',
  'Last stand with a machine and long-range hero support'
]
const error = (message = 'Example request interrupted.') =>
  Response.json({ error: message }, { status: 503 })
export function personalRoom(scene: string, shared: MetaTeam[]) {
  let sequence = 60
  const nextId = () =>
    '00000000-0000-4000-8000-' + String(++sequence).padStart(12, '0')
  const stamp = '2026-11-01T08:15:00Z'
  let teams: PersonalTeam[] =
    scene === 'personal-empty'
      ? []
      : Array.from({ length: scene === 'personal-full' ? 26 : 12 }, (_, i) => {
          const source = shared[[0, 1, 2, 3, 5, 4][i % 6]!]!
          return {
            id: nextId(),
            side: i < 6 ? 'offense' : 'defense',
            name: name[i] ?? 'Extra guard ' + i,
            notes: source.notes,
            priority: source.priority,
            heroes: source.heroes,
            linePosition:
              i >= 6 && i < (scene === 'personal-full' ? 11 : 9) ? i - 5 : null,
            updatedAt: stamp
          }
        })
  let visits = 0,
    interrupted = false
  return async (url: URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (method === 'GET') {
      if (scene === 'personal-retry' && ++visits <= 2) return error()
      if (scene === 'personal-pending')
        await new Promise((resolve) => setTimeout(resolve, 4300))
      return Response.json({ teams })
    }
    if (
      !interrupted &&
      ((scene === 'line-retry' && method === 'PUT') ||
        (scene === 'personal-save-retry' && method === 'PATCH') ||
        (scene === 'personal-delete-retry' && method === 'DELETE'))
    ) {
      interrupted = true
      return error()
    }
    if (method === 'DELETE') {
      const id = url.searchParams.get('id')
      teams = teams.filter((t) => t.id !== id)
      return Response.json({ ok: true })
    }
    const body = JSON.parse(String(init?.body))
    if (method === 'PUT') {
      const ids: string[] = body.teamIds
      if (
        ids.length > 5 ||
        ids.some(
          (id) => !teams.some((t) => t.side === 'defense' && t.id === id)
        )
      )
        return error('Check the defense teams.')
      teams = teams.map((t) => ({
        ...t,
        linePosition: ids.includes(t.id) ? ids.indexOf(t.id) + 1 : null
      }))
      return Response.json({ ok: true })
    }
    if ('use_against' in body || (method === 'PATCH' && 'side' in body))
      return error('Unsupported team field.')
    if (method === 'POST') {
      const team = {
        ...body,
        id: nextId(),
        updatedAt: stamp,
        linePosition: null
      }
      teams.push(team)
      return Response.json({ team }, { status: 201 })
    }
    teams = teams.map((t) => (t.id === body.id ? { ...t, ...body } : t))
    return Response.json({ team: teams.find((t) => t.id === body.id) })
  }
}
