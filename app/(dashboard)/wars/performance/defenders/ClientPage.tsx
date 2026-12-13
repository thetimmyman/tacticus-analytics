'use client'
import WarHeroes from '../../_components/WarHeroes'

export default function DefenderPerformancePage({
  guildCode
}: {
  guildCode: string | null
}) {
  return (
    <WarHeroes side="defense" title="Defense Heroes" guildCode={guildCode} />
  )
}
