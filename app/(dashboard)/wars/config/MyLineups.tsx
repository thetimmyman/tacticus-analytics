'use client'
import { Panel } from '@tacticus/ui-kit'
import LineupEditor from '../_components/LineupEditor'

export default function MyLineups({ guildCode }: { guildCode: string }) {
  return (
    <div className="space-y-(--kit-gap)">
      <Panel
        title="My defensive lineups"
        headingLevel={2}
        meta="Personal teams for defending a zone."
      >
        <LineupEditor
          guildCode={guildCode}
          lineupType="defensive"
          maxLineups={5}
          notesPrompt="When should you use this lineup?"
        />
      </Panel>
      <Panel
        title="My offensive lineups"
        headingLevel={2}
        meta="Personal teams for attacking a zone."
      >
        <LineupEditor
          guildCode={guildCode}
          lineupType="offensive"
          maxLineups={10}
          notesPrompt="Which teams does this lineup counter?"
        />
      </Panel>
    </div>
  )
}
