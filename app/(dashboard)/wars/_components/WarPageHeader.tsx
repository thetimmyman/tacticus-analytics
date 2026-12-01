'use client'

import { Chip, PageHeader } from '@tacticus/ui-kit'

export default function WarPageHeader({
  title,
  description,
  badgeLabel
}: {
  title: string
  description?: string
  badgeLabel?: string
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      meta={badgeLabel ? <Chip>{badgeLabel}</Chip> : undefined}
    />
  )
}
