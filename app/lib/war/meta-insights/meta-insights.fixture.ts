import type { MetaInsightsSnapshot } from './meta-insights'

/** Synthetic counts for tests; not real battle data. */
export const TEST_SNAPSHOT: MetaInsightsSnapshot = {
  version: 1,
  generatedAt: '2026-11-30',
  seasons: [26],
  battles: 1000,
  attackMow: {
    Mech: {
      necroReanimator: [810, 1000],
      tyranBiovore: [440, 500],
      tauBroadside: [160, 200]
    },
    GSC: { tyranBiovore: [970, 1000], astraOrdnanceBattery: [470, 500] }
  },
  defenceMow: {
    GSC: { blackForgefiend: [300, 1000], tyranBiovore: [260, 1000] }
  },
  matchups: {
    Mech: { GSC: [710, 1000], CRIMJ: [67, 100] },
    GSC: { GSC: [94, 100], CRIMJ: [92, 100] }
  },
  levelHolds: { GSC: { '2': [41, 100], '5': [160, 1000] } }
}
