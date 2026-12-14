import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'
import { NextRequest, NextResponse } from 'next/server'
import { Errors } from '@/app/lib/errors/AppError'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import { serviceDb } from '@/app/lib/db'

export const dynamic = 'force-dynamic'

export const GET = withAdminGuards({ guard: 'app-admin' }, async () => {
  const supabase = serviceDb()

  const { data, error } = await supabase
    .from('raid_progression_config')
    .select('*')
    .neq('scope', 'global')
    .order('scope')
    .order('is_active', { ascending: false })

  if (error) {
    throw Errors.database(error.message)
  }

  const configs = data ?? []
  const codes = [
    ...new Set(configs.map((row) => row.scope).filter(isGuildUuid))
  ]
  if (!codes.length) return NextResponse.json({ configs })

  // Internal codes are unsuitable as labels in a confirmation dialog.
  const { data: guilds, error: lookupError } = await supabase
    .from('guild_config')
    .select('guild_code,display_name,guild_tag')
    .in('guild_code', codes)
  const labels = new Map<string, string>()
  if (!lookupError)
    for (const guild of guilds ?? []) {
      if (!guild.guild_code) continue
      const label = formatGuildDisplayLabel(guild)
      if (label !== 'Guild' && !isGuildUuid(label))
        labels.set(guild.guild_code, label)
    }
  return NextResponse.json({
    configs: configs.map((row) =>
      isGuildUuid(row.scope)
        ? { ...row, guild_label: labels.get(row.scope) ?? null }
        : row
    )
  })
})

export const PUT = withAdminGuards(
  { guard: 'app-admin' },
  async (request: NextRequest) => {
    const body = await request.json()
    const { id, is_active } = body as { id: string; is_active: boolean }

    if (!id || typeof is_active !== 'boolean') {
      throw Errors.fromResponse(400, { error: 'id and is_active are required' })
    }

    const supabase = serviceDb()

    const { data: target, error: fetchError } = await supabase
      .from('raid_progression_config')
      .select('scope')
      .eq('id', id)
      .single()

    if (fetchError || !target) {
      throw Errors.fromResponse(404, { error: 'Config not found' })
    }

    if (target.scope === 'global') {
      throw Errors.gone(
        'Global progression controls are retired; progression now comes from captured season lineups'
      )
    }

    // Separate UPDATEs could leave zero active rows on failure.
    const { error: updateError } = await supabase.rpc(
      'set_active_progression_config',
      { p_id: id, p_is_active: is_active }
    )

    if (updateError) {
      throw Errors.database(updateError.message)
    }

    return NextResponse.json({ success: true })
  }
)
