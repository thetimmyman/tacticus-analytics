export function AssignmentFAQ() {
  return (
    <details className="rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) text-sm text-primary-wh40k">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">
        How assignments work
      </summary>
      <dl className="grid gap-(--kit-pad) border-t border-(--card-border) py-(--kit-pad) sm:grid-cols-2">
        {[
          [
            'Who chooses each turn?',
            'The plan uses recent damage and token budgets. Officers can change targets or skip bosses on the Targets tab. The queue updates automatically.'
          ],
          [
            'Who is ready?',
            'A ready player has a planned turn left, a target still in play and at least one token available. Turn counts can include multiple targets for one player.'
          ],
          [
            'Why did a target change?',
            'If an earlier turn is expected to finish a target, the plan can redirect a later turn. Open the player row to see the original target.'
          ],
          [
            'What counts as an estimate?',
            'The live season includes recorded turns. Future stages forecast HP after the whole stage. Other seasons use planning projections when available.'
          ]
        ].map(([title, copy]) => (
          <div key={title}>
            <dt className="font-semibold">{title}</dt>
            <dd className="mt-1 text-secondary-wh40k">{copy}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
