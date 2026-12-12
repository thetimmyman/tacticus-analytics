import { memo } from 'react'
import { getMetaTeamColorClasses } from '@/app/lib/meta/meta-team-styling'

interface MultipleCategoryBadgesProps {
  categories: string[]
  className?: string
}

export const getCategoryColor = (category: string): string =>
  getMetaTeamColorClasses(category, false)

const MultipleCategoryBadges = memo(function MultipleCategoryBadges({
  categories,
  className = ''
}: MultipleCategoryBadgesProps) {
  const badge = (category: string, extra = '') => (
    <span
      key={category}
      className={`inline-flex min-w-0 max-w-full items-center rounded-md border px-1.5 py-0.5 text-xs font-medium wrap-anywhere ${getCategoryColor(category)} ${extra}`}
    >
      {category}
    </span>
  )
  if (categories.length < 2) return badge(categories[0] ?? 'Other', className)
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-1 ${className}`}>
      {categories.map((category) => badge(category))}
    </div>
  )
})

export default MultipleCategoryBadges
