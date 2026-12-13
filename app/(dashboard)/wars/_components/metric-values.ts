import type { WarRow } from './war-analytics-types'
const rounded = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const signed = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 0
})
export const number = (value: number | null) =>
  value == null ? '—' : rounded.format(value)
export const rate = (value: number | null) =>
  value == null ? '—' : percent.format(value) + '%'
export const difference = (value: number | null) =>
  value == null ? '—' : signed.format(value)
export const margin = (war: WarRow) =>
  war.guild_score != null && war.opponent_score != null
    ? war.guild_score - war.opponent_score
    : null
export function result(war: WarRow) {
  switch (war.war_result) {
    case 'win':
      return 'Win'
    case 'loss':
      return 'Loss'
    case 'draw':
      return 'Draw'
    default:
      return 'Unknown'
  }
}
export const opponent = (war: WarRow) =>
  war.opponent_guild_name?.trim() || 'Unknown opponent'

export function scoreline(war: WarRow) {
  const { guild_score: home, opponent_score: away } = war
  if (home == null) return away == null ? 'No scores' : 'Rival ' + number(away)
  if (away == null) return 'Guild ' + number(home)
  return number(home) + ' – ' + number(away)
}
