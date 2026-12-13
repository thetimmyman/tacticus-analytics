'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef
} from 'react'
import {
  GuildTheme,
  getAvailableThemes,
  getGuildThemeClient,
  applyThemeToCSS
} from '@/app/lib/theme-system'
import type { PlayerMapping } from '@tacticus/app-core/types'
import { createComponentLogger } from '@/app/lib/logging/client'
const logger = createComponentLogger('components.ThemeProvider')
import { generateContrastVariables } from '@/app/lib/utils/contrast'
import { useLocalStorage } from '@/app/lib/hooks/useLocalStorage'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'

type SaveState = 'idle' | 'saving' | 'failed' | 'saved'

interface ThemeContextType {
  themeReady: boolean
  defaultThemeCode: string
  activeThemeChoice: string
  previewThemeCode: string | null
  previewTheme: (code: string | null) => void
  themeSaveState: SaveState
  applySavedTheme: (code: string) => void
  theme: GuildTheme
  guildCode: string
  currentThemeCode: string
  setGuildCode: (code: string) => void
  setTheme: (code: string) => Promise<{ success: boolean; error?: string }>
  availableThemes: Array<{ code: string; name: string; category: string }>
  resetToGuildTheme: () => Promise<{ success: boolean; error?: string }>
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

// SSR fallback when context is unavailable.
const SSR_FALLBACK = {
  themeReady: false,
  defaultThemeCode: 'dark',
  activeThemeChoice: '',
  previewThemeCode: null,
  previewTheme: (_code: string | null) => {},
  themeSaveState: 'idle',
  applySavedTheme: (_code: string) => {},
  theme: { primary: '#ef4444', secondary: '#dc2626', accent: '#b91c1c' },
  guildCode: '',
  currentThemeCode: '',
  setGuildCode: () => {},
  setTheme: async (_code: string) => ({
    success: false,
    error: 'SSR fallback'
  }),
  availableThemes: [],
  resetToGuildTheme: async () => ({ success: false, error: 'SSR fallback' })
} as const

async function updateThemePreference(userId: string, themePreference: string) {
  const { dbClient } = await import('@/app/lib/db/client')
  return dbClient()
    .from(CURRENT_USER_PLAYER_MAPPING)
    .update({ theme_preference: themePreference })
    .eq('user_id', userId)
    .eq('is_current', true)
    .select('theme_preference')
}

export function useTheme() {
  const context = useContext(ThemeContext)

  if (!context) {
    return SSR_FALLBACK
  }
  return context
}

interface ThemeProviderProps {
  children: React.ReactNode
  initialGuild?: string
  selectedGuild?: string
  profile?: PlayerMapping | null
}

export function ThemeProvider({
  children,
  initialGuild = 'dark',
  selectedGuild,
  profile
}: ThemeProviderProps) {
  const effectiveGuild = selectedGuild || profile?.guild_code || initialGuild

  const [themeOverride, setThemeOverride, isHydrated] = useLocalStorage<
    string | null
  >('theme-override', null)
  const [resolved, setThemeState] = useState<{
    code: string
    theme: GuildTheme
  } | null>(null)
  const [previewThemeCode, setPreview] = useState<string | null>(null)
  const [themeSaveState, setSaveState] = useState<SaveState>('idle')
  const saving = useRef(false)
  // A reset removes the browser override. Keep following the current guild
  // immediately, even if the server-rendered profile still has an old choice.
  const [resetFor, setResetFor] = useState<string | null>(null)
  const userId = profile?.user_id ?? ''
  const role = profile?.role ?? ''
  const guild = profile?.guild_code ?? ''
  const availableThemes = useMemo(
    () => getAvailableThemes({ role, guild_code: guild }),
    [role, guild]
  )
  const storedChoice =
    isHydrated && typeof themeOverride === 'string' ? themeOverride : null
  const activeThemeChoice =
    storedChoice ||
    (resetFor === userId ? 'guild' : profile?.theme_preference) ||
    (profile || initialGuild !== 'dark' ? 'guild' : 'dark')
  const choice = previewThemeCode ?? activeThemeChoice
  const currentThemeCode = choice === 'guild' ? effectiveGuild : choice

  const previewTheme = useCallback(
    (code: string | null) => {
      if (
        code === null ||
        code === 'guild' ||
        availableThemes.some((option) => option.code === code)
      )
        setPreview(code)
    },
    [availableThemes]
  )

  useEffect(() => {
    let cancelled = false
    // Apply the palette and its attribute together. A slower custom lookup
    // must never repaint a newer choice or reapply a cancelled preview.
    void getGuildThemeClient(currentThemeCode).then((loaded) => {
      if (cancelled) return
      applyThemeToCSS(loaded)
      const root = document.documentElement
      root.setAttribute('data-theme', currentThemeCode)
      root.style.setProperty(
        '--accent-opacity-20',
        'rgba(var(--accent-rgb), 0.2)'
      )
      root.style.setProperty('--hover-bg', 'rgba(var(--accent-rgb), 0.1)')
      for (const [property, value] of Object.entries(
        generateContrastVariables(loaded)
      ))
        root.style.setProperty(property, value)
      setThemeState({ code: currentThemeCode, theme: loaded })
    })
    return () => {
      cancelled = true
    }
  }, [currentThemeCode])

  const applyChoice = useCallback(
    (code: string) => {
      setResetFor(code === 'guild' ? userId : null)
      setThemeOverride(code === 'guild' ? null : code)
      setPreview(null)
    },
    [setThemeOverride, userId]
  )

  // The profile editor already persists all fields together.
  const applySavedTheme = useCallback(
    (code: string) => {
      applyChoice(code)
      setSaveState('saved')
    },
    [applyChoice]
  )

  const setTheme = async (themeCode: string) => {
    if (
      themeCode !== 'guild' &&
      !availableThemes.some((option) => option.code === themeCode)
    )
      return { success: false, error: 'This theme is unavailable.' }
    if (saving.current)
      return { success: false, error: 'A theme is already saving.' }
    saving.current = true
    try {
      applyChoice(themeCode)
      if (userId) {
        setSaveState('saving')
        const { data, error } = await updateThemePreference(userId, themeCode)
        // A member can have current mappings in more than one guild.
        if (
          error ||
          !data?.length ||
          !data.every((row) => row.theme_preference === themeCode)
        ) {
          logger.warn(
            { code: error?.code ?? null },
            'Theme preference update was not confirmed'
          )
          setSaveState('failed')
          return {
            success: false,
            error: 'Theme applied here. Could not save to your profile.'
          }
        }
      }
      setSaveState('saved')
      return { success: true }
    } catch {
      setSaveState('failed')
      return {
        success: false,
        error: 'Could not save the theme to your profile.'
      }
    } finally {
      saving.current = false
    }
  }

  return (
    <ThemeContext.Provider
      value={{
        themeReady: resolved?.code === currentThemeCode,
        theme: resolved?.theme || {
          name: 'Loading',
          primary: '#fff',
          secondary: '#ccc',
          accent: '#999',
          background: { from: '#000', via: '#111', to: '#000' },
          cardBg: '#222',
          cardBorder: '#333',
          text: { primary: '#fff', secondary: '#ccc', accent: '#999' }
        },
        guildCode: currentThemeCode,
        defaultThemeCode: effectiveGuild,
        activeThemeChoice,
        previewThemeCode,
        previewTheme,
        themeSaveState,
        applySavedTheme,
        currentThemeCode,
        setGuildCode: setThemeOverride,
        setTheme,
        availableThemes,
        resetToGuildTheme: () => setTheme('guild')
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}
