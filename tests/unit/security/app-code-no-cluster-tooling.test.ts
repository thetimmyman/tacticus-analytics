import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Application code ships to browsers and API clients. Operator release steps
// (cluster commands, in-cluster hostnames, private deploy scripts) belong to
// the release runbook, not to UI text or API responses.
const APP_ROOTS = ['app', 'components', 'lib', 'hooks', 'contexts']
const SOURCE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/u
const CLUSTER_TOOLING =
  /\bkubectl\b|\bk3s\b|\.svc\.cluster\.local\b|\bscripts\/deploy\//u

function trackedAppSources(): string[] {
  const out = execFileSync('git', ['ls-files', '-z', '--', ...APP_ROOTS], {
    encoding: 'utf8'
  })
  return out.split('\0').filter((file) => SOURCE.test(file))
}

function offendingLines(file: string): string[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, index) =>
      CLUSTER_TOOLING.test(line) ? [`${file}:${index + 1}`] : []
    )
}

describe('application code keeps operator cluster tooling out', () => {
  it('scans the tracked application sources', () => {
    expect(trackedAppSources().length).toBeGreaterThan(100)
  })

  it('names no cluster commands, in-cluster hosts or private deploy scripts', () => {
    const offending = trackedAppSources().flatMap(offendingLines)
    expect(offending).toEqual([])
  })

  it('recognises the patterns it guards against', () => {
    expect(CLUSTER_TOOLING.test('kubectl rollout undo deployment/web')).toBe(
      true
    )
    expect(CLUSTER_TOOLING.test('the k3s deploy path')).toBe(true)
    expect(CLUSTER_TOOLING.test('http://db.ns.svc.cluster.local:5432')).toBe(
      true
    )
    expect(CLUSTER_TOOLING.test('./scripts/deploy/release.sh')).toBe(true)
    expect(CLUSTER_TOOLING.test('Deploy with immutable image tags')).toBe(false)
  })
})
