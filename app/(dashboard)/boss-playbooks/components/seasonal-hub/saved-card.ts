import type {
  SeasonalBossCardData,
  SeasonalEncounterData,
  SeasonalHubRoleEntry
} from '../../seasonal-hub-utils'
import type { HubBossState } from './types'
import { clampThreshold } from '@/app/lib/boss-ops/persistence'

function replaceEncounters(
  card: SeasonalBossCardData,
  main: SeasonalEncounterData,
  sides: SeasonalEncounterData[]
): SeasonalBossCardData {
  return {
    ...card,
    mainEncounter: main,
    sideEncounters: sides,
    targetToken: main.targetToken,
    roleIds: main.roleIds
  }
}

export function afterTargetSave(
  card: SeasonalBossCardData,
  key: string,
  amount: number
) {
  const apply = (item: SeasonalEncounterData) =>
    item.key !== key
      ? item
      : {
          ...item,
          targetToken: {
            skip: false,
            source: null,
            ...item.targetToken,
            targetTokens: amount
          }
        }
  return replaceEncounters(
    card,
    apply(card.mainEncounter),
    card.sideEncounters.map(apply)
  )
}

function assigned(roles: SeasonalHubRoleEntry[]) {
  return {
    roleIds: roles.map((row) => row.id),
    roleLabels: Object.fromEntries(roles.map((row) => [row.id, row.label]))
  }
}

/** Only called after the complete Herald write, including any skip mirror. */
export function afterHeraldSave(
  card: SeasonalBossCardData,
  saved: HubBossState
): SeasonalBossCardData {
  const main = {
    ...card.mainEncounter,
    ...assigned(saved.mainRoles),
    notes: saved.mainNotes,
    extraLinks: saved.mainMessage.extraLinks ?? card.mainEncounter.extraLinks
  }
  const sides = card.sideEncounters.map((item, index) => {
    const side = index === 0 ? saved.side1 : saved.side2
    if (!side) return item
    const behaviour = saved.pingMode === 'skip_all' ? 'skip' : side.behaviour
    const message = index === 0 ? saved.side1Message : saved.side2Message
    return {
      ...item,
      ...assigned(index === 0 ? saved.side1Roles : saved.side2Roles),
      extraLinks: message?.extraLinks ?? item.extraLinks,
      notes: side.notes,
      behaviour,
      thresholdHpPct:
        behaviour === 'threshold' ? clampThreshold(side.threshold) : null,
      targetToken:
        item.targetToken && behaviour !== item.behaviour
          ? { ...item.targetToken, skip: behaviour === 'skip' }
          : item.targetToken
    }
  })
  return {
    ...replaceEncounters(card, main, sides),
    seasonOps: {
      pingMode: saved.pingMode,
      mainNotes: saved.mainNotes,
      side1Notes: sides[0]?.notes,
      side2Notes: sides[1]?.notes,
      side1Behaviour: sides[0]?.behaviour ?? 'kill',
      side2Behaviour: sides[1]?.behaviour ?? 'kill',
      side1ThresholdHpPct: sides[0]?.thresholdHpPct ?? null,
      side2ThresholdHpPct: sides[1]?.thresholdHpPct ?? null
    }
  }
}
