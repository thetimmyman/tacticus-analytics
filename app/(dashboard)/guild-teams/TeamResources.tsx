import {
  TOKEN_CAP,
  formatCountdown,
  type PlayerTokenInfo
} from './guild-teams-shared'

// Keep the snapshot readable with a keyboard or on touch screens.
export function TeamResources({ info }: { info?: PlayerTokenInfo }) {
  const tokens = info?.tokens_available
  const bombs = info?.bombs_available_live
  if (tokens == null && bombs == null)
    return (
      <span className="text-xs text-secondary-wh40k">Availability unknown</span>
    )
  const count =
    tokens == null ? null : Math.min(TOKEN_CAP, Math.max(0, Math.round(tokens)))
  const next =
    count != null && count < TOKEN_CAP
      ? formatCountdown(info?.token_next_in_seconds)
      : null
  const bombTime =
    bombs === 0 ? formatCountdown(info?.bomb_next_in_seconds) : null
  return (
    <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs font-normal tabular-nums text-secondary-wh40k lg:flex-col">
      <span>
        {count == null ? 'Tokens unknown' : count + '/' + TOKEN_CAP + ' tokens'}
        {next ? ' · next in ' + next : ''}
      </span>
      <span>
        {bombs == null
          ? 'Bomb unknown'
          : bombs > 0
            ? 'Bomb ready'
            : 'Bomb used'}
        {bombTime ? ' · next in ' + bombTime : ''}
      </span>
    </span>
  )
}
