/** On a signed-in page without workspace navigation, keep the sync trigger
 * above the safe area. Pages with navigation use the header instead. */
export const CORNER_STACK_SYNC_SLOT_CLASS =
  'fixed bottom-[calc(var(--mobile-navigation-offset)_+_1rem)] right-[calc(1rem_+_env(safe-area-inset-right))] z-40'

export const STICKY_ACTION_CLEARANCE_CLASS =
  'bottom-[calc(var(--mobile-navigation-offset)_+_0.5rem)] sm:bottom-[calc(var(--mobile-navigation-offset)_+_1rem)]'
