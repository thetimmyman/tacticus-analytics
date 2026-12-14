import { Chip } from '@tacticus/ui-kit'
import type { Publication } from './carousel-model'

export function PublicationChip({ row }: { row: Publication }) {
  const { status, position } = row
  if (status === 'On home')
    return (
      <Chip tone="good">
        {status} · {position}
      </Chip>
    )
  if (status === 'Scheduled') return <Chip tone="accent">{status}</Chip>
  if (status === 'Waiting')
    return (
      <Chip tone="warn">
        {status} · {position}
      </Chip>
    )
  return <Chip>{status}</Chip>
}
