import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Target, ArrowUpRight } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import type { AwardSeries, AwardTier } from '@/app/lib/achievements/collection'
import {
  addGoal,
  createGoalId,
  EMPTY_DRAFT,
  MAX_UNIT_LENGTH,
  type ParsedDraft
} from '@/app/lib/goals/model'
import {
  getBrowserStorage,
  loadGoals,
  saveGoals
} from '@/app/lib/goals/storage'
import { GoalForm } from '../goals/GoalForm'

// This is a manual snapshot. The progress numbers never go into a URL, and
// the goals list isn't read or changed until the viewer submits the form.
export function AwardGoal({
  series,
  tier,
  userId
}: {
  series: AwardSeries
  tier: AwardTier
  userId: string
}) {
  const [state, setState] = useState<'ready' | 'draft' | 'saved' | 'existing'>(
    'ready'
  )
  const savedLink = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (state === 'saved' || state === 'existing') savedLink.current?.focus()
  }, [state])
  const opener = (
    <Button
      type="button"
      variant="outline"
      aria-haspopup="dialog"
      onClick={() => setState('draft')}
      className="min-h-11 w-full gap-2 text-sm"
    >
      <Target aria-hidden className="size-4" />
      Set as goal
    </Button>
  )

  function save(fields: Extract<ParsedDraft, { ok: true }>['fields']) {
    const storage = getBrowserStorage()
    const { goals, status } = loadGoals(storage, userId)
    if (status === 'unavailable')
      return 'This browser is blocking storage. Allow site storage to save a goal.'
    if (status === 'corrupt' || status === 'partial')
      return 'Some saved goals could not be read. Check the list in Goals before adding another.'
    const same = goals.some(
      (g) =>
        !g.done &&
        g.title === fields.title &&
        g.target === fields.target &&
        g.unit === fields.unit
    )
    if (same) {
      setState('existing')
      return null
    }
    const next = addGoal(goals, fields, {
      now: new Date(),
      newId: createGoalId
    })
    if (!next.ok) return next.message
    const result = saveGoals(storage, userId, next.goals)
    if (!result.ok)
      return result.reason === 'full'
        ? 'This browser is out of space. Free some space and try again.'
        : 'Couldn’t save the goal on this device. Allow site storage and try again.'
    setState('saved')
    return null
  }
  if (state === 'saved' || state === 'existing')
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <span role="status">
          {state === 'saved'
            ? 'Goal saved on this device.'
            : 'Already tracking this target.'}
        </span>
        <Link
          ref={savedLink}
          href="/goals"
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4"
        >
          View goals
          <ArrowUpRight aria-hidden className="size-4" />
        </Link>
      </div>
    )
  return (
    <>
      {opener}
      {state === 'draft' && (
        <GoalForm
          mode="add"
          initial={{
            ...EMPTY_DRAFT,
            title: tier.displayName,
            target: String(tier.threshold),
            current: String(series.currentValue),
            unit:
              series.metricLabel.length <= MAX_UNIT_LENGTH
                ? series.metricLabel
                : ''
          }}
          onSave={save}
          onCancel={() => setState('ready')}
          hint="Start from this award’s current value. This goal stays in your browser. Update its progress manually."
        />
      )}
    </>
  )
}
