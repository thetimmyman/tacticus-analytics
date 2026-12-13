import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const schema = new URL('../local-schema/', import.meta.url)
const read = (file) => readFile(new URL(file, schema), 'utf8')
const source = await read(
  '../../../supabase/migrations/20261213223400_player_season_comparisons.sql'
)
const canonical = await read('canonical-objects.sql')
const manifest = JSON.parse(await read('manifest.json'))
const entries = JSON.parse(await read('migrations.json'))
const hash = (sql) => createHash('sha256').update(sql).digest('hex')
const functions = source.match(
  /CREATE OR REPLACE FUNCTION public\.get_player_[\s\S]*?\n\$\$;/g
)
const executable = (sql) => sql.replace(/^[ \t]*--[^\n]*\n/gm, '')

test('desktop player reports use the current scoring and loop definitions', () => {
  assert.equal(functions.length, 3)
  for (const definition of functions) {
    const name = definition.match(/public\.(\w+)\(/)[1]
    const pins = manifest.objects.filter((entry) => entry.name === name)
    assert.equal(pins.length, 1)
    assert.equal(pins[0].sourceFileSha256, hash(source))
    assert.equal(pins[0].canonicalStatementSha256, hash(definition))
    assert.ok(canonical.includes(executable(definition)), name)
    assert.equal(canonical.split('FUNCTION public.' + name + '(').length, 2)
  }
})

test('every supported schema upgrades to the same scoring functions exactly once', async () => {
  const target = hash(canonical + (await read('authority.sql')))
  const current =
    '4968901996948d0e961c016818e1277e162b3dcf9f04800c47430d359aaf726e'
  const patch = executable(functions.join('\n\n')) + '\n'
  assert.equal(entries.filter(({ from }) => from === current).length, 1)
  for (const entry of entries) {
    const sql =
      (await read('migrations/' + entry.file)) +
      (entry.append ? '\n' + (await read('migrations/' + entry.append)) : '')
    assert.equal(entry.to, target)
    assert.equal(entry.sha256, hash(sql))
    assert.equal(sql.split(patch).length, 2)
    assert.ok(sql.endsWith(patch))
    if (entry.from === current) assert.equal(sql, patch)
  }
})
