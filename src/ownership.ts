import type { Manager, Registration, Resolution, Row } from './types.js'
import { realpathSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

const packageName = /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/

export function register(row: Row, current: () => Resolution): Registration | undefined {
  const resolution = current()
  if (!resolution?.profileDir || !Array.isArray(resolution.entries) || !Array.isArray(resolution.bundlePlugins))
    return
  if (!row.id || !row.name || !packageName.test(row.name))
    return
  const source = resolution.entries.find(e => e.name === row.name && e.scope === 'profile')
  if (!source?.version)
    return
  return { id: row.id, name: row.name, directory: realpathSync(source.packageDir), version: source.version, current }
}

/** Require both an independently selected provider and the same physical module. */
export function retained(manager: Manager, target: string, plugin: Registration): boolean {
  try {
    const { name, id, directory, version } = plugin
    if (target === name || !packageName.test(target))
      return false
    const { profileDir, entries, bundlePlugins } = plugin.current()
    const mapping = entries.find(e => e.name === name && e.scope === 'profile')
    const binding = bundlePlugins.find(e => e.name === name)
    if (!binding || !mapping?.declarer || mapping.version !== version || realpathSync(mapping.packageDir) !== directory)
      return false

    const modules = join(profileDir, 'node_modules')
    const owner = relative(modules, binding.bundleDir).split(sep).join('/')
    if (!packageName.test(owner) || owner === target || realpathSync(binding.bundleDir) !== realpathSync(dirname(mapping.declarer)))
      return false
    const removing = realpathSync(join(modules, target))
    if ([directory, realpathSync(binding.bundleDir)].some(path => path === removing || path.startsWith(removing + sep)))
      return false

    const bundles = manager.listing(new Set([owner, target]))
    const other = bundles.find(b => b.name === owner)
    const removed = bundles.find(b => b.name === target)
    return !!removed?.installed && !removed.enabled && removed.removable && !removed.error
      && !!other?.installed && other.enabled && !other.error
      && other.rows.some(row => row.rowId === id && row.moduleName === name)
  }
  catch {
    // Stale contexts, inaccessible links or incomplete runtime data: let DSH decide.
    return false
  }
}
