import { ChevronDown } from 'lucide-react'
const topics = [
  {
    question: 'How are battles weighted?',
    explanation:
      'For each encounter, compare the player’s average damage with the guild or cluster average. Weight that percentage by the number of qualifying battles. Encounters with more battles have more influence.',
    example:
      'Three battles at +20% and two at +10% give (3 × 20 + 2 × 10) ÷ 5 = +16%.'
  },
  {
    question: 'How does token use change a score?',
    explanation:
      'Token weighting adjusts the battle result for participation. Divide tokens spent by the maximum possible or the average spent in your comparison group. The ratio stops at 100%. The maximum includes tokens lost at the cap.',
    example:
      'At +16% for battles and 80% participation, the adjusted result is 1.16 × 0.80 − 1 = −7.2%. If token records are missing, the report can estimate participation from battle counts.'
  },
  {
    question: 'How do targets and loss work?',
    explanation:
      'For each encounter, divide actual damage by the expected damage for the tokens used. The target sets how many tokens it should take to clear the encounter. The report uses officer targets or historical benchmarks when available, then weights each score by tokens spent.',
    example:
      'A score of 0.80 on five tokens falls short by one token of expected damage. The heatmap prints losses starting at 0.15 tokens. Open a cell for the full result. Skipped or unscored encounters carry no score or loss.'
  },
  {
    question: 'Which battles count?',
    explanation:
      'Legendary and Mythic are selected by default. Use Filters to change rarities and include or exclude primes. Boss details show Legendary and Mythic encounters in the selected season. Bomb damage is separate. A finishing hit may be excluded when it falls below the qualifying damage threshold.',
    example:
      'Battle results compare with the selected guild or cluster. The guild comparison below the rankings uses the cluster average for each encounter. Missing comparisons show a dash.'
  },
  {
    question: 'Which seasons and loops count?',
    explanation:
      'Previous 5 seasons ends just before the selected season. The battle report weights the available Legendary and Mythic results by battle count. Token participation uses the seasons with records for that player. Target scores use tokens spent across the period.',
    example:
      'In Season 112, the five-season report covers Seasons 107–111. The heatmap and target editor are single-season views. Rank change compares the last two selected loops across the guild before search or minimum-token filters. Positive numbers mean a move up.'
  }
]

export function PerformanceFAQ() {
  return (
    <details
      className="group rounded-xl border border-(--card-border) bg-(--card-bg) px-(--kit-pad) py-1 text-primary-wh40k"
      data-component="performance-faq"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-base font-semibold [&::-webkit-details-marker]:hidden">
        Scoring guide{' '}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 group-open:rotate-180 motion-safe:transition-transform"
        />
      </summary>
      <p className="pb-3 text-sm text-secondary-wh40k">
        Battle and Token use <strong className="text-primary-wh40k">0%</strong>{' '}
        as the baseline. Target uses{' '}
        <strong className="text-primary-wh40k">1.00</strong>. Results to the
        right of the line are above the benchmark.
      </p>
      {topics.map(({ question, explanation, example }) => (
        <details
          key={question}
          className="group/topic border-t border-(--card-border)"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            {question}
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 group-open/topic:rotate-180 motion-safe:transition-transform"
            />
          </summary>
          <div className="max-w-prose space-y-2 pb-3 text-sm text-secondary-wh40k">
            <p>{explanation}</p>
            <p className="border-l-2 border-(--accent) pl-3 text-primary-wh40k">
              {example}
            </p>
          </div>
        </details>
      ))}
    </details>
  )
}
