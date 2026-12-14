'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { clearGuildSettingsCache } from '@/app/lib/calculations/guild-settings'
import { validCutoff, type AwardRuleSnapshot } from './award-settings'

export interface UpdateVOTLWSettingsInput {
  guildCode: string
  applyTokenOffenderFiltering: boolean
  tokenOffenderThreshold: number
  tokenAbuserThreshold: number
  expected: AwardRuleSnapshot
}

type UpdateVOTLWSettingsResult =
  { success: true } | { success: false; error: string; conflict?: boolean }

export async function updateVOTLWSettingsAction(
  input: UpdateVOTLWSettingsInput
): Promise<UpdateVOTLWSettingsResult> {
  try {
    const { profile } = await requireRole('officer')
    const {
      guildCode,
      tokenOffenderThreshold: offender,
      tokenAbuserThreshold: abuser,
      expected
    } = input
    if (
      !profile.guild_code ||
      profile.guild_code.toUpperCase() !== guildCode.toUpperCase()
    ) {
      return {
        success: false,
        error: 'You can only update settings for your own guild.'
      }
    }
    if (
      !expected ||
      typeof input.applyTokenOffenderFiltering !== 'boolean' ||
      typeof expected.applyTokenOffenderFiltering !== 'boolean' ||
      !validCutoff(offender, expected.tokenOffenderThreshold) ||
      !validCutoff(abuser, expected.tokenAbuserThreshold) ||
      abuser < offender
    ) {
      return { success: false, error: 'Check the two token thresholds.' }
    }
    const supabase = await db()
    // Match the original rule in the update itself so a second officer
    // cannot unknowingly replace changes made after this page opened.
    let update = supabase
      .from('guild_config')
      .update({
        apply_token_offender_filtering: input.applyTokenOffenderFiltering,
        token_offender_threshold: offender,
        token_abuser_threshold: abuser,
        updated_at: new Date().toISOString()
      })
      .eq('guild_code', profile.guild_code)
      .eq(
        'apply_token_offender_filtering',
        expected.applyTokenOffenderFiltering
      )
    for (const [column, value] of [
      ['token_offender_threshold', expected.tokenOffenderThreshold],
      ['token_abuser_threshold', expected.tokenAbuserThreshold]
    ] as const) {
      update =
        value === null ? update.is(column, null) : update.eq(column, value)
    }
    const { data, error } = await update.select('guild_code').maybeSingle()
    if (error) return { success: false, error: 'Unable to confirm the save.' }
    if (!data)
      return {
        success: false,
        conflict: true,
        error: 'Refresh the guild settings and check for changes.'
      }
    await clearGuildSettingsCache(profile.guild_code)
    revalidatePath('/votlw')
    return { success: true }
  } catch {
    return { success: false, error: 'Unable to confirm the save.' }
  }
}
