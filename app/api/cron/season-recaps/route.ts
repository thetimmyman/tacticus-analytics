import { NextRequest, NextResponse } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import { cronGuard } from '@/app/lib/scheduler/cron-guard'
import { requireCronSecret } from '@/app/lib/scheduler/require-cron-secret'
import { sendSeasonReminders } from '@/app/lib/season-recap/reminders'
import { sendSeasonRecaps } from '@/app/lib/season-recap/sweep'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Sends each season recap that is due. Safe to call at any time. */
export const POST = withErrorHandler(async (request: NextRequest) => {
  requireCronSecret(request)
  const guard = await cronGuard()
  if (!guard.shouldExecute)
    return NextResponse.json({ skipped: true, reason: guard.reason })
  const db = serviceDb()
  const [recaps, reminders] = await Promise.all([
    sendSeasonRecaps(db),
    sendSeasonReminders(db)
  ])
  return NextResponse.json({ ...recaps, reminders })
})
