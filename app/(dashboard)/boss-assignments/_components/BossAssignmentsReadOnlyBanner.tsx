interface BossAssignmentsReadOnlyBannerProps {
  canEdit: boolean
}

export function BossAssignmentsReadOnlyBanner({
  canEdit
}: BossAssignmentsReadOnlyBannerProps) {
  if (canEdit) return null

  return (
    <div
      role="note"
      aria-label="Read-only assignment access"
      className="border-l-2 border-(--accent) pl-2 text-xs text-secondary-wh40k sm:text-sm"
    >
      <span className="font-semibold text-primary-wh40k">Read-only view.</span>{' '}
      Assignments are managed by your guild&apos;s officers and leaders.
    </div>
  )
}
