import type { Manager, Operation, Resolution, Row } from '../src/types.js'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { attach } from '../src/manager.js'
import { register } from '../src/ownership.js'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) {
    if (root.startsWith(join(tmpdir(), 'detach-test-')))
      rmSync(root, { recursive: true, force: true })
  }
})

const shared = { id: 'style', name: '@demo/style' }
const unrelated = { id: 'icons', name: 'icons' }

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'detach-test-'))
  roots.push(root)
  const dir = (name: string) => join(root, 'node_modules', name)
  const owner = '@example/b'
  for (const name of ['a', owner, shared.name, unrelated.name])
    mkdirSync(dir(name), { recursive: true })

  const rows = [shared, unrelated]
  const data: Resolution = {
    profileDir: root,
    entries: rows.map(({ name }) => ({
      name,
      version: '2.5.0',
      scope: 'profile',
      packageDir: dir(name),
      declarer: join(dir(owner), 'package.json'),
    })),
    bundlePlugins: rows.map(({ name }) => ({ name, bundleDir: dir(owner) })),
  }

  class FakeManager implements Manager {
    enabled = true
    provider = true
    outcome: Awaited<ReturnType<Manager['reload']>> = { warnings: [] }
    async reload() { return this.outcome }
    change(fn: Operation, _request: { stage: string, target: string }, _reason: string) { return fn({}) }
    bundleRows(_name: string) { return rows }
    listing(only: Set<string>) {
      return [...only].map(name => ({
        name,
        enabled: name === owner ? this.provider : this.enabled,
        removable: true,
        installed: true,
        rows: rows.map(row => ({ rowId: row.id, moduleName: row.name })),
      }))
    }

    remove() {
      return this.change(async () => {
        this.listing(new Set(['a']))
        const snapshot = this.bundleRows('a')
        if (this.enabled) {
          this.bundleRows('a') // a second lookup must not replace the first snapshot
          this.enabled = false
          await this.reload()
        }
        return snapshot
      }, { target: 'a', stage: 'remove' }, 'remove')
    }
  }

  const manager = new FakeManager()
  const use = (row: Row) => attach(manager, register(row, () => data)!)
  return { data, manager, use, rows, dir }
}

it.each([true, false])('handles selected=%s without a DSH version field', async (enabled) => {
  const { manager, use, rows } = setup()
  manager.enabled = enabled
  const dispose = use(shared)
  const pending = manager.remove()
  expect(manager.bundleRows('a')).toBe(rows)
  expect(await pending).toEqual([unrelated])
  expect(rows).toEqual([shared, unrelated])
  dispose()
  expect(await manager.remove()).toEqual(rows)
})

it('shares hooks until the last plugin leaves', async () => {
  const { manager, use } = setup()
  const a = use(shared)
  const b = use(unrelated)
  expect(await manager.remove()).toEqual([])
  a()
  a()
  expect(await manager.remove()).toEqual([shared])
  b()
  for (const method of ['bundleRows', 'listing', 'change', 'reload'])
    expect(Object.hasOwn(manager, method)).toBe(false)
})

it.each(['missing', 'other-copy', 'different-version', 'disabled', 'restart', 'warning', 'wrong-owner', 'inside-target'])('keeps DSH checks: %s', async (scenario) => {
  const { manager, use, data, rows, dir } = setup()
  if (scenario === 'inside-target')
    data.entries[0].packageDir = realpathSync(dir('a'))
  use(shared)
  if (scenario === 'missing')
    data.bundlePlugins = []
  if (scenario === 'other-copy')
    data.entries[0].packageDir = dir('icons')
  if (scenario === 'different-version')
    data.entries[0].version = '3.0.0'
  if (scenario === 'disabled')
    manager.provider = false
  if (scenario === 'restart')
    manager.outcome.restartReason = 'package-moved'
  if (scenario === 'warning')
    manager.outcome.warnings = ['failed activation']
  if (scenario === 'wrong-owner')
    data.entries[0].declarer = join(dir('a'), 'package.json')
  expect(await manager.remove()).toEqual(rows)
})

it('does not overwrite another patch on cleanup', () => {
  const { manager, use } = setup()
  const dispose = use(shared)
  const other = () => []
  manager.bundleRows = other
  dispose()
  expect(manager.bundleRows).toBe(other)
})

it('ignores missing capabilities and unrelated operations', async () => {
  const { manager, use, rows } = setup()
  expect(register(shared, () => ({} as Resolution))).toBeUndefined()
  use(shared)
  expect(await manager.change(async () => manager.bundleRows('a'), { stage: 'enable', target: 'a' }, 'bundle')).toBe(rows)
})
