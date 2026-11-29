import 'server-only'

import path from 'node:path'
import { promises as fs } from 'node:fs'
import { createComponentLogger } from '@/app/lib/logging'
import { GAME_DATA_ROOT } from '@/app/lib/data/game-data-root'

const logger = createComponentLogger('player.item-catalog')
const ITEMS_JSON_PATH = path.join(GAME_DATA_ROOT, 'items.json')
const MAX_WARNED_FALLBACK_IDS = 500

const CANONICAL_ITEM_TYPE_PREFIXES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:I|R)_Booster_Block_[A-Za-z0-9][A-Za-z0-9_-]*$/, 'I_Booster_Block'],
  [/^(?:I|R)_Booster_Crit_[A-Za-z0-9][A-Za-z0-9_-]*$/, 'I_Booster_Crit'],
  [/^(?:I|R)_Crit_[A-Za-z0-9][A-Za-z0-9_-]*$/, 'I_Crit'],
  [/^(?:I|R)_Block_[A-Za-z0-9][A-Za-z0-9_-]*$/, 'I_Block'],
  [/^(?:I|R)_Defensive_[A-Za-z0-9][A-Za-z0-9_-]*$/, 'I_Defensive']
]

/** Infer equipment slot type from canonical Snowprint item/relic ID prefixes. */
export function inferItemTypeFromId(itemId: string): string | null {
  if (!itemId) return null
  for (const [pattern, itemType] of CANONICAL_ITEM_TYPE_PREFIXES) {
    if (pattern.test(itemId)) return itemType
  }
  return null
}

let cachedItemTypes: Map<string, string> | null = null
const warnedFallbackItemIds = new Set<string>()

async function loadItemTypes(): Promise<Map<string, string>> {
  if (cachedItemTypes) return cachedItemTypes

  const itemTypes = new Map<string, string>()
  try {
    const raw = await fs.readFile(ITEMS_JSON_PATH, 'utf8')
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [itemId, value] of Object.entries(
        parsed as Record<string, unknown>
      )) {
        if (!value || typeof value !== 'object') continue
        const itemType = (value as Record<string, unknown>).itemType
        if (typeof itemType === 'string' && itemType) {
          itemTypes.set(itemId, itemType)
        }
      }
    }
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      'Failed to load item catalog; equipment slots will remain unclassified'
    )
  }

  cachedItemTypes = itemTypes
  return itemTypes
}

export async function loadItemTypeMap(
  itemIds: Iterable<string>
): Promise<Map<string, string>> {
  const catalog = await loadItemTypes()
  const result = new Map<string, string>()
  if (catalog.size === 0) return result

  for (const itemId of itemIds) {
    const itemType = catalog.get(itemId)
    if (itemType) {
      result.set(itemId, itemType)
      continue
    }

    const inferredType = inferItemTypeFromId(itemId)
    if (!inferredType) continue

    result.set(itemId, inferredType)
    if (
      !warnedFallbackItemIds.has(itemId) &&
      warnedFallbackItemIds.size < MAX_WARNED_FALLBACK_IDS
    ) {
      warnedFallbackItemIds.add(itemId)
      logger.warn(
        { itemId, inferredType },
        'Item ID has no usable type in items.json; classified via canonical prefix fallback'
      )
    }
  }
  return result
}
