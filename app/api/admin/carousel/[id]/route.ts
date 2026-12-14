import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'
import { rowRevision, nextRevision } from '@/app/api/admin/_lib/row-revision'
import { NextResponse } from 'next/server'
import { db } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'

const conflict = () =>
  Errors.conflict(
    'This update changed or was removed. Check the latest version.'
  )

async function expectedRevision(
  client: Awaited<ReturnType<typeof db>>,
  id: string,
  request: Request
) {
  const revision = rowRevision(request)
  if (revision !== undefined) return revision
  // Older clients have no revision header. Protect the interval from
  // this read to their write as well.
  const { data, error } = await client
    .from('carousel_items')
    .select('updated_at')
    .eq('id', id)
    .maybeSingle()
  if (error) throw Errors.database('Could not check this update')
  if (!data) throw conflict()
  return data.updated_at
}

export const PUT = withAdminGuards(
  { guard: 'app-admin' },
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params
    const supabase = await db()
    const expected = await expectedRevision(supabase, id, request)
    const body = await request.json()

    const change = supabase
      .from('carousel_items')
      .update({
        title: body.title,
        description: body.description,
        image_url: body.image_url,
        link_url: body.link_url,
        link_text: body.link_text,
        item_type: body.item_type,
        promo_code: body.promo_code,
        background_color: body.background_color,
        text_color: body.text_color,
        accent_color: body.accent_color,
        is_active: body.is_active,
        priority: body.priority,
        starts_at: body.starts_at,
        expires_at: body.expires_at,
        updated_at: nextRevision(expected)
      })
      .eq('id', id)

    const matched =
      expected === null
        ? change.is('updated_at', null)
        : change.eq('updated_at', expected)
    const { data: item, error } = await matched.select().maybeSingle()
    if (error) throw Errors.database('Failed to save the update')
    if (!item) throw conflict()
    return NextResponse.json({ item })
  }
)

export const DELETE = withAdminGuards(
  { guard: 'app-admin' },
  async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params
    const client = await db()
    const expected = await expectedRevision(client, id, request)
    const change = client.from('carousel_items').delete().eq('id', id)
    const matched =
      expected === null
        ? change.is('updated_at', null)
        : change.eq('updated_at', expected)
    const { data, error } = await matched.select('id').maybeSingle()
    if (error) throw Errors.database('Failed to delete the update')
    if (!data) throw conflict()
    return NextResponse.json({ success: true, id: data.id })
  }
)
