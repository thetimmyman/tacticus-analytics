import type {
  PlayerStatsState,
  PlayerStatsAction,
  PlayerStatsSelection
} from './types'

export const createInitialState = (
  selection: PlayerStatsSelection
): PlayerStatsState => ({
  status: 'idle',
  selection,
  searchTerm: selection.player,
  availablePlayers: [],
  // An empty result still completes the lookup and allows the fallback guild.
  playerGuildMap: null,
  context: null,
  stats: null,
  tokens: null,
  supabaseError: null,
  errorMessage: null,
  playerMapping: null,
  rankingsVersion: 0,
  lastUpdatedKey: ''
})

export const playerStatsReducer = (
  state: PlayerStatsState,
  action: PlayerStatsAction
): PlayerStatsState => {
  switch (action.type) {
    case 'SET_SEARCH_TERM':
      return { ...state, searchTerm: action.payload }
    case 'SET_AVAILABLE_PLAYERS':
      return {
        ...state,
        availablePlayers: action.payload.players,
        playerGuildMap: action.payload.guildMap,
        playerChoices: action.payload.choices,
        seasonNames: action.payload.seasonNames
      }
    case 'SELECT_PLAYER':
      return {
        ...state,
        selection: {
          ...state.selection,
          player: action.payload.player,
          pickedGuild: action.payload.pickedGuild,
          guild: state.selection.guild
        },
        searchTerm: action.payload.player,
        context: null,
        stats: null,
        tokens: null,
        supabaseError: null,
        errorMessage: null,
        playerMapping: null,
        rankingsVersion: 0,
        lastUpdatedKey: ''
      }
    case 'SET_CONTEXT':
      return {
        ...state,
        context: action.payload,
        selection: { ...state.selection, guild: action.payload.resolvedGuild }
      }
    case 'SET_STATUS':
      return { ...state, status: action.payload }
    case 'SET_STATS':
      return {
        ...state,
        stats: action.payload.stats,
        lastUpdatedKey: action.payload.key,
        status: action.payload.stats ? 'success' : state.status
      }
    case 'MERGE_STATS':
      return {
        ...state,
        stats: state.stats
          ? { ...state.stats, ...action.payload.stats }
          : action.payload.stats,
        lastUpdatedKey: action.payload.key,
        status: 'success'
      }
    case 'SET_TOKENS':
      return { ...state, tokens: action.payload }
    case 'SET_SUPABASE_ERROR':
      return { ...state, supabaseError: action.payload }
    case 'SET_ERROR_MESSAGE':
      return { ...state, errorMessage: action.payload }
    case 'SET_MAPPING':
      return { ...state, playerMapping: action.payload }
    case 'INCREMENT_RANKINGS':
      return { ...state, rankingsVersion: state.rankingsVersion + 1 }
    case 'RESET_FOR_SEARCH':
      return {
        ...state,
        selection: { ...state.selection, player: action.payload.player },
        context: null,
        stats: null,
        tokens: null,
        supabaseError: null,
        errorMessage: null,
        playerMapping: null,
        rankingsVersion: 0,
        lastUpdatedKey: '',
        status: 'idle'
      }
    case 'RESET_FOR_PLAYER':
      return {
        ...state,
        selection: { ...state.selection, player: action.payload.player },
        context: null,
        stats: null,
        tokens: null,
        supabaseError: null,
        errorMessage: null,
        playerMapping: null,
        rankingsVersion: 0,
        lastUpdatedKey: ''
      }
    case 'SET_SELECTION': {
      const { player, guild, season, pickedGuild } = state.selection
      const nextPickedGuild = action.payload.keepPickedGuild
        ? pickedGuild
        : undefined
      const next: PlayerStatsSelection = {
        player,
        guild: nextPickedGuild ?? action.payload.guild ?? guild,
        season: action.payload.season ?? season,
        ...(nextPickedGuild ? { pickedGuild: nextPickedGuild } : {})
      }
      if ((pickedGuild ?? guild) === next.guild && season === next.season) {
        return pickedGuild === next.pickedGuild && guild === next.guild
          ? state
          : { ...state, selection: next }
      }
      // Old names, results and assignments belong to the previous season.
      return {
        ...createInitialState(next),
        searchTerm: state.searchTerm,
        availablePlayers: state.availablePlayers,
        status: player ? 'loading' : 'idle'
      }
    }
    default:
      return state
  }
}

export const buildPlayerKey = (player: string, guild: string, season: string) =>
  `${player?.trim().toLowerCase() || ''}::${guild?.trim().toLowerCase() || ''}::${season || ''}`
