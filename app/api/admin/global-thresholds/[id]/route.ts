import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'
import { NextRequest, NextResponse } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'

import { rowRevision, nextRevision } from '@/app/api/admin/_lib/row-revision'
import { resolveRankName } from '@/app/lib/tacticus/ranks'
import { apiCache } from '@tacticus/app-core/unified-cache'
import { z } from 'zod'

const minimum = z.number().int().min(0).max(60).nullish()
const thresholdChange = z
  .object({
    min_rank: z.string().min(1),
    min_rank_index: z.number().int().nonnegative(),
    min_ability_active: minimum,
    min_ability_passive: minimum,
    notes: z.string().nullish()
  })
  .refine((row) => resolveRankName(row.min_rank_index) === row.min_rank)

export const PUT = withAdminGuards(
  { guard: 'app-admin' },
  async (
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await params

    const parsed = thresholdChange.safeParse(
      await request.json().catch(() => null)
    )
    if (!parsed.success)
      throw Errors.validation('Check the rank and ability minimums.')
    const {
      min_rank,
      min_rank_index,
      min_ability_active,
      min_ability_passive,
      notes
    } = parsed.data
    let expected = rowRevision(request)
    const supabase = serviceDb()
    if (expected === undefined) {
      // Clients predating the review screen can only guard changes since this read.
      const { data, error } = await supabase
        .from('global_strength_thresholds')
        .select('updated_at')
        .eq('id', id)
        .maybeSingle()
      if (error) throw Errors.database('Could not check the current threshold')
      if (!data) throw Errors.notFound('Threshold not found')
      expected = data.updated_at
    }
    const change = supabase
      .from('global_strength_thresholds')
      .update({
        min_rank,
        min_rank_index,
        min_ability_active: min_ability_active ?? null,
        min_ability_passive: min_ability_passive ?? null,
        notes: notes ?? null,
        updated_at: nextRevision(expected)
      })
      .eq('id', id)
    const matched =
      expected === null
        ? change.is('updated_at', null)
        : change.eq('updated_at', expected)
    const { data: threshold, error } = await matched.select().maybeSingle()
    if (error) throw Errors.database('Could not save the threshold')
    if (!threshold)
      throw Errors.conflict('This threshold changed or was removed.')
    apiCache.invalidate(undefined, 'global-threshold')
    return NextResponse.json({ threshold })
  }
)
