import type { WorkspaceSection } from './workspaces'

/** The path a section claims: its `activePrefix` when set, otherwise its `href`. */
function sectionMatchPath(section: WorkspaceSection): string {
  return section.activePrefix ?? section.href
}

/**
 * True when the pathname is the section's path or lies beneath it. The match
 * stops at a path boundary, so `/war` never claims `/war-tracking`.
 */
export function isSectionActive(
  pathname: string,
  section: WorkspaceSection
): boolean {
  if (section.external) return false
  const matchPath = sectionMatchPath(section)
  return pathname === matchPath || pathname.startsWith(`${matchPath}/`)
}

/**
 * The single section that best describes the pathname. When several sections
 * claim it (`/wars` and `/wars/lineups` both claim `/wars/lineups/offense`),
 * the most specific path wins, so one row carries the current-page state.
 */
export function resolveActiveSection(
  pathname: string,
  sections: readonly WorkspaceSection[]
): WorkspaceSection | null {
  let best: WorkspaceSection | null = null
  for (const section of sections) {
    if (!isSectionActive(pathname, section)) continue
    if (
      !best ||
      sectionMatchPath(section).length > sectionMatchPath(best).length
    ) {
      best = section
    }
  }
  return best
}
