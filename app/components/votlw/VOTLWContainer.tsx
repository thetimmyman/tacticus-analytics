'use client'

import { useQueryClient } from '@tanstack/react-query'
import type { UserRole } from '@tacticus/app-core/types'
import { updateVOTLWSettingsAction } from './actions'
import { useVOTLWData } from './hooks/useVOTLWData'
import { SeasonAwards } from './SeasonAwards'
import VOTLWGuildSettingsPanel from './VOTLWGuildSettingsPanel'

interface VOTLWContainerProps {
  selectedGuild: string
  selectedSeason: string
  userRole?: UserRole
}

export default function VOTLWContainer({
  selectedGuild,
  selectedSeason,
  userRole = 'member'
}: VOTLWContainerProps) {
  const client = useQueryClient()
  const { data, isLoading, isFetching, isError, refetch } = useVOTLWData(
    selectedGuild,
    selectedSeason
  )
  const refresh = () => {
    void refetch()
  }
  const settings = data?.ruleSnapshot
  const edit = userRole === 'leader' || userRole === 'officer'
  return (
    <SeasonAwards
      key={JSON.stringify([selectedGuild, selectedSeason])}
      guild={selectedGuild}
      season={selectedSeason}
      record={data}
      loading={isLoading}
      refreshing={isFetching}
      failed={isError}
      refreshAction={refresh}
      settings={
        edit &&
        settings && (
          <VOTLWGuildSettingsPanel
            key={selectedGuild}
            guildCode={selectedGuild}
            userRole={userRole}
            initialApplyTokenOffenderFiltering={
              settings.applyTokenOffenderFiltering
            }
            initialOffenderThreshold={settings.tokenOffenderThreshold}
            initialAbuserThreshold={settings.tokenAbuserThreshold}
            saveAction={updateVOTLWSettingsAction}
            onRefresh={refresh}
            onSettingsSaved={() => {
              void client.invalidateQueries({
                queryKey: ['votlw-data', selectedGuild]
              })
            }}
          />
        )
      }
    />
  )
}
