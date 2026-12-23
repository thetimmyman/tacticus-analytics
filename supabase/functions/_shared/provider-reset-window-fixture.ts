const realNow = Date.now

/**
 * For tests that send through the real guard: from this call on, `Date.now` runs
 * from the given UTC time of today, so no result depends on the hour of the run.
 * It changes only the clock of its own process: no setting can move the window.
 */
export function startClockAt(time: string): void {
  const start = realNow()
  const today = new Date(start).toISOString().slice(0, 10)
  const shift = Date.parse(`${today}T${time}:00Z`) - start
  Date.now = () => realNow() + shift
}

/**
 * What a setting is, the setting, and how many minutes before and after midnight
 * its window reaches. Node and the edge run the same cases.
 */
export const RESET_WINDOW_CASES: Array<[string, string, number, number]> = [
  ['the default itself', '23:55-00:05', 5, 5],
  ['a minute more on each side', '23:54-00:06', 6, 6],
  ['wider on both sides', ' 23:30-00:30 ', 30, 30],
  ['an hour, all of it extra time before', '23:05-00:05', 55, 5],
  ['an hour, all of it extra time after', '23:55-00:55', 5, 55],
  ['a minute over an hour', '23:04-00:05', 5, 5],
  ['a few minutes at midday', '11:58-12:03', 5, 5],
  ['an hour at midday', '11:30-12:30', 5, 5],
  ['only the half before midnight', '23:55-00:00', 5, 5],
  ['wider before, but over at midnight', '23:30-00:00', 5, 5],
  ['only the half after midnight', '00:00-00:05', 5, 5],
  ['wider after, but not open before midnight', '00:00-00:30', 5, 5],
  ['a minute late to open', '23:56-00:30', 5, 5],
  ['a minute early to close', '23:30-00:04', 5, 5],
  ['the minutes just before', '23:45-23:55', 5, 5],
  ['the minutes just after', '00:05-00:15', 5, 5],
  ['the default the wrong way round', '00:05-23:55', 5, 5],
  ['no length', '23:55-23:55', 5, 5],
  ['not a window', 'off', 5, 5]
]
