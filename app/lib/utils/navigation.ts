export function getHrefWithSeason(
  href: string,
  currentSeason: string | null
): string {
  if (!currentSeason || href === '/') return href

  // Append to the query without re-encoding existing filters or changing the
  // fragment used by in-page links such as the personal API key shortcut.
  const index = href.indexOf('#')
  const path = index < 0 ? href : href.slice(0, index)
  const fragment = index < 0 ? '' : href.slice(index)
  const separator = path.includes('?') ? '&' : '?'
  return `${path}${separator}season=${encodeURIComponent(currentSeason)}${fragment}`
}
