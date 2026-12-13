'use client'

import { Button, Panel, Skeleton } from '@tacticus/ui-kit'
import { PreferenceEditor } from './boss-preferences/PreferenceEditor'
import {
  useBossPreferences,
  type BossFavoritesProps
} from './boss-preferences/useBossPreferences'

export default function BossFavorites(props: BossFavoritesProps) {
  const {
    playerId,
    guildCode,
    local = process.env.NEXT_PUBLIC_RUNTIME_PROFILE === 'desktop'
  } = props
  if (!playerId || !guildCode)
    return (
      <Panel title="Boss preferences" headingLevel={2}>
        <p className="text-sm text-secondary-wh40k">
          Link a player in a guild to set raid boss preferences.
        </p>
      </Panel>
    )
  return (
    <CurrentBosses
      {...props}
      key={JSON.stringify([playerId, guildCode, local])}
      local={local}
    />
  )
}

function CurrentBosses(props: BossFavoritesProps) {
  const { state, status, draft, edit, save, reload } = useBossPreferences(props)
  if (state.kind !== 'ready') {
    return (
      <Panel title="Boss preferences" headingLevel={2}>
        {state.kind === 'loading' ? (
          <div role="status" aria-label="Loading boss preferences">
            <Skeleton className="h-8 w-2/3 rounded-md" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert" className="text-sm">
              Could not load your boss preferences. Your saved choices are
              unchanged.
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              onClick={reload}
            >
              Try again
            </Button>
          </div>
        )}
      </Panel>
    )
  }
  return (
    <PreferenceEditor
      playerId={props.playerId}
      guildCode={props.guildCode}
      catalog={state.catalog}
      saved={state.saved}
      status={status}
      draft={draft}
      edit={edit}
      save={save}
    />
  )
}
