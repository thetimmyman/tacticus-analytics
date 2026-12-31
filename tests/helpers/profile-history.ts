import type { DetachedWindowAPI } from 'happy-dom'

declare const happyDOM: DetachedWindowAPI

// happy-dom queues hashchange for pushState and replaceState. Let it finish
// before a new profile mounts or a pending focus change interrupts typing.
export function settleProfileHistory() {
  return happyDOM.waitUntilComplete()
}

export function replaceProfileUrl(url: string, state: unknown = null) {
  window.history.replaceState(state, '', url)
  return settleProfileHistory()
}
