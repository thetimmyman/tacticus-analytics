/**
 * Builds a `listFactors()` response in the pinned SDK's shape: `all` holds every factor,
 * finished or not, and each type bucket (`totp`, `phone`, `webauthn`) holds only the
 * verified factors of that type. Tests must not hand the components a `totp` bucket with
 * unfinished factors in it: the real SDK never does.
 */
export type FakeFactor = {
  id: string
  factor_type: 'totp' | 'phone' | 'webauthn'
  status: 'verified' | 'unverified'
  friendly_name?: string
  created_at?: string
}

export function sdkFactorList(factors: FakeFactor[]) {
  const verified = (type: FakeFactor['factor_type']) =>
    factors.filter((f) => f.factor_type === type && f.status === 'verified')
  return {
    data: {
      all: factors,
      totp: verified('totp'),
      phone: verified('phone'),
      webauthn: verified('webauthn'),
      recovery_code: []
    },
    error: null
  }
}
