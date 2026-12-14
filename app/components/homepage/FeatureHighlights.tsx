import { ChartNoAxesCombined, Map, Shield, Users } from 'lucide-react'

const features = [
  {
    icon: ChartNoAxesCombined,
    title: 'Compare raid teams',
    description:
      'See damage per token, team lineups and battle history for each boss.'
  },
  {
    icon: Users,
    title: 'Plan assignments',
    description:
      'Match each player’s available tokens and roster to upcoming targets.'
  },
  {
    icon: Map,
    title: 'Review Guild War',
    description:
      'Study matchups, compare attack and defence lineups and review past wars.'
  },
  {
    icon: Shield,
    title: 'Coordinate your guild',
    description:
      'Manage members, compare guilds in your cluster and share results on Discord.'
  }
]

export function FeatureHighlights() {
  return (
    <section
      aria-label="Guild tools"
      className="mx-auto grid max-w-7xl gap-5 px-4 py-7 sm:grid-cols-2 sm:px-6 sm:py-10 lg:grid-cols-4 lg:gap-8 lg:px-8"
    >
      {features.map(({ icon: Icon, title, description }) => (
        <div key={title} className="flex gap-3 lg:block">
          <Icon
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-(--primary) lg:mb-3 lg:size-6"
          />
          <div>
            <h2 className="text-base font-bold tracking-tight text-primary-wh40k">
              {title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-secondary-wh40k">
              {description}
            </p>
          </div>
        </div>
      ))}
    </section>
  )
}
