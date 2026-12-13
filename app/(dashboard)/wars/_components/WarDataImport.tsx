'use client'

import { Panel } from '@tacticus/ui-kit'
import { useWarImport } from '../_hooks/useWarImport'
import { WarImportReview } from './WarImportReview'
import { WarReportInput } from './WarReportInput'
import { WarReportDownload } from './WarReportDownload'

function ManualImport({ guildCode }: { guildCode: string }) {
  const state = useWarImport(guildCode)
  return (
    <div className="space-y-(--kit-gap)">
      <div className="grid min-w-0 gap-(--kit-gap) lg:grid-cols-2">
        <WarReportInput state={state} />
        <WarImportReview state={state} guildCode={guildCode} />
      </div>
      <WarReportDownload guildCode={guildCode} locked={state.submitting} />
    </div>
  )
}
export default function WarDataImport({
  guildCode,
  userRole
}: {
  guildCode: string
  userRole: string
}) {
  if (userRole !== 'leader' && userRole !== 'officer')
    return (
      <Panel title="War reports" headingLevel={2}>
        <p className="text-sm">
          Only guild leaders and officers can import or export war reports. Your
          current role is <strong>{userRole}</strong>.
        </p>
        <p className="mt-2 text-sm text-secondary-wh40k">
          Ask an officer to add missing wars for your guild.
        </p>
      </Panel>
    )
  return <ManualImport key={guildCode} guildCode={guildCode} />
}
