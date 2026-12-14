export interface AwardRuleSnapshot {
  applyTokenOffenderFiltering: boolean
  tokenOffenderThreshold: number | null
  tokenAbuserThreshold: number | null
}

// Guild setup can store higher values. Only a deliberate edit in this view
// needs to fit the award editor’s narrower range.
export const validCutoff = (value: number, existing: number | null) =>
  Number.isInteger(value) &&
  value >= 1 &&
  (value <= 14 || (existing === value && value <= 100))

export const sameRule = (a: AwardRuleSnapshot, b: AwardRuleSnapshot) =>
  a.tokenOffenderThreshold === b.tokenOffenderThreshold &&
  a.tokenAbuserThreshold === b.tokenAbuserThreshold &&
  a.applyTokenOffenderFiltering === b.applyTokenOffenderFiltering
