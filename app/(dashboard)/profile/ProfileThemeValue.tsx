'use client'

import { useTheme } from '@/app/components/ThemeProvider'

export function ProfileThemeValue({ fallback }: { fallback?: string | null }) {
  const { activeThemeChoice, availableThemes, themeSaveState } = useTheme()
  const selected = availableThemes.find(
    (item) => item.code === activeThemeChoice
  )
  const label =
    activeThemeChoice === 'guild'
      ? 'Guild default'
      : (selected?.name ?? fallback ?? 'Default')
  return (
    <>
      {label}
      {themeSaveState === 'failed' ? ' (this device only)' : ''}
    </>
  )
}
