import { BookOpen, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

function Topic({
  question,
  children
}: {
  question: ReactNode
  children: ReactNode
}) {
  return (
    <details className="group/topic border-t border-(--card-border)">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 text-sm font-semibold text-primary-wh40k [&::-webkit-details-marker]:hidden">
        <span>{question}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 group-open/topic:rotate-180"
        />
      </summary>
      <div className="max-w-prose space-y-2 pb-3 text-sm leading-relaxed wrap-anywhere text-secondary-wh40k">
        {children}
      </div>
    </details>
  )
}

export function WarsFAQ() {
  return (
    <details
      data-component="wars-faq"
      className="group/help min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) text-primary-wh40k"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <BookOpen
          aria-hidden="true"
          className="size-4 shrink-0 text-secondary-wh40k"
        />
        How war reports work
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 group-open/help:rotate-180"
        />
      </summary>
      <Topic question="When do attacks start?">
        <p>
          Preparation lasts 24 hours and attacks last 36. The report uses the
          scheduled end to work out both phases. All deadlines show UTC.
          Estimates use the start time or a previous match when the schedule is
          incomplete.
        </p>
        <p>
          You can open the board during preparation, before an opponent is
          known. After attacks end, the last score remains visible while the
          final result syncs.
        </p>
      </Topic>
      <Topic question="Which matches count toward the record?">
        <p>
          War history covers completed matches with a known opponent. The guild
          record spans all war seasons. Changing the history filters narrows the
          list below the record.
        </p>
        <p>
          Win rate is wins divided by all recorded wins, losses and draws. A
          draw or missing result ends a streak. Margin is your guild’s score
          minus the opponent’s score. The average requires a result and both
          scores. A dash means the value is unavailable.
        </p>
        <p>
          Select a recent margin or an opponent to open the report. In Guild
          Metrics, check the selected range before comparing totals. A fixed
          number of recent wars can span more than one season.
        </p>
      </Topic>
      <Topic question="How do I compare zones and maps?">
        <p>
          Open a match’s board for its layout. For comparisons across wars, use
          Maps and choose a side. Offense measures your guild’s attacks. Defense
          follows opponents attacking your zones. Compare similar battlefield
          levels and check the number of attempts behind each rate.
        </p>
      </Topic>
      <Topic question={<>Offense &amp; Defense Heroes — Hero Performance</>}>
        <p>
          Uses count appearances in your guild’s battles. Offense shows the
          share of attacks that captured a zone. Defense shows how often your
          guild held the zone and how many points the attackers earned.
        </p>
        <p>
          Offense reads <code>attacker_units_json</code> and defense reads{' '}
          <code>defender_units_json</code>. A missing portrait can mean the hero
          has no matching catalog image. Scores and kills describe the battle as
          a whole. A dash means an average is unavailable. Select a hero to
          compare another hero in the same period.
        </p>
      </Topic>
      <Topic question="How do lineups, cores and pairs differ?">
        <p>
          A lineup groups five heroes regardless of slot order. A core is a pair
          or trio used together. Flex options show other heroes seen alongside
          the core.
        </p>
        <p>
          Global lineups and trios include archived community data. Pairs use
          tracked battles. The results include up to 500 of the most used groups
          in your selection. Pin one to compare another group with it. Check the
          number of uses before trusting a high rate.
        </p>
      </Topic>
      <Topic question="How do I check a team?">
        <p>
          In Team Analysis, pick five heroes from your synced roster or the full
          catalog. Review recorded battles for that lineup by opponent, zone and
          debuff. A team without recorded matches has no win rate yet.
        </p>
      </Topic>
    </details>
  )
}
