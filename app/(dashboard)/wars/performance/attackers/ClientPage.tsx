'use client'
import WarHeroes from '../../_components/WarHeroes'

export default function AttackerPerformancePage({
  guildCode
}: {
  guildCode: string | null
}) {
  return (
    <WarHeroes side="offense" title="Offense Heroes" guildCode={guildCode} />
  )
}
