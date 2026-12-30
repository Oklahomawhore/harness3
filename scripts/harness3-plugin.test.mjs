/** The optional Codex plugin adds a handoff skill alongside Live's existing editor integration. */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'

const root = resolve(import.meta.dirname, '..')
const directory = join(root, 'plugins', 'harness3')
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const manifest = json(join(directory, 'plugin.json'))

test('the local marketplace offers one opt-in Harness³ plugin with a discoverable handoff skill', () => {
  const market = json(join(root, '.agents/plugins/marketplace.json'))
  const matches = market.plugins.filter(entry => entry.name === manifest.name)
  assert.equal(matches.length, 1)
  const [entry] = matches
  assert.equal(`${entry.name}@${market.name}`, 'harness3@harness3-plugins')
  assert.equal(entry.policy.installation, 'AVAILABLE')
  assert.deepEqual(entry.source, { source: 'local', path: './plugins/harness3' })
  const skill = readFileSync(join(root, entry.source.path, 'skills/handoff/SKILL.md'), 'utf8')
  const [, metadata] = /^---\r?\n([\s\S]+?)\r?\n---\r?\n/.exec(skill) ?? []
  assert.ok(metadata)
  const { name, description } = parse(metadata)
  assert.equal(name, 'handoff')
  assert.ok(description.trim())
})

test('the handoff plugin leaves hook and MCP registration to Live', () => {
  for (const config of [manifest, manifest.extensions?.['com.openai'] ?? {}]) {
    for (const key of ['hooks', 'mcpServers', 'apps']) assert.equal(Object.hasOwn(config, key), false, key)
  }
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => join(entry.parentPath, entry.name))
  assert.deepEqual(files.sort(), [join(directory, 'plugin.json'), join(directory, 'skills/handoff/SKILL.md')])
})
