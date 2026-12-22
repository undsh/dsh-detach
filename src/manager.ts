import type { Manager, Registration, Removal, Row } from './types.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { retained } from './ownership.js'

const key = Symbol.for('undsh.dsh-detach.v1')
const methods = ['change', 'listing', 'bundleRows', 'reload'] as const

function install(manager: Manager): { members: Set<Registration>, patch: Manager } {
  const members = new Set<Registration>()
  const scope = new AsyncLocalStorage<Removal>()
  // Cordis wraps methods on property access. Never retain a caller-bound proxy
  // from the first plugin: it can be unloaded before other registrations.
  const original = Object.getPrototypeOf(manager) as Manager
  if (!original || !Object.isExtensible(manager) || methods.some(k => Object.hasOwn(manager, k) || typeof original[k] !== 'function'))
    throw new Error('unsupported plugin manager')

  function reconcile(self: Manager, state: Removal, rows: Row[]): void {
    state.finished = true
    for (const plugin of members) {
      const index = rows.findIndex(row => row?.id === plugin.id && row.name === plugin.name)
      if (index >= 0 && retained(self, state.target, plugin))
        rows.splice(index, 1)
    }
  }

  const patch: Manager = {
    change(operation, request, reason, ...rest) {
      if (reason !== 'remove' || request?.stage !== 'remove' || typeof request.target !== 'string')
        return original.change.call(this, operation, request, reason, ...rest)
      const target = request.target
      return original.change.call(this, async (result) => {
        // This callback runs under the manager's profile writer lock.
        const state: Removal = { target, finished: false }
        try {
          return await scope.run(state, operation, result)
        }
        finally {
          state.finished = true
        }
      }, request, reason, ...rest)
    },
    listing(only) {
      const bundles = original.listing.call(this, only)
      const state = scope.getStore()
      if (state && !state.finished && state.enabled === undefined && only instanceof Set && only.size === 1 && only.has(state.target) && Array.isArray(bundles)) {
        const bundle = bundles.find(b => b?.name === state.target)
        if (bundle?.installed && bundle.removable && !bundle.error && typeof bundle.enabled === 'boolean')
          state.enabled = bundle.enabled
      }
      return bundles
    },
    bundleRows(name) {
      const rows = original.bundleRows.call(this, name)
      const state = scope.getStore()
      if (!state || state.finished || state.rows || state.enabled === undefined || state.target !== name || !Array.isArray(rows))
        return rows
      // removeBundle snapshots contributions before deselection. Only its own
      // copy changes. Later lookups (e.g. protectsManager) must be left alone.
      const snapshot = rows.slice()
      if (state.enabled)
        state.rows = snapshot
      else
        reconcile(this, state, snapshot)
      return snapshot
    },
    async reload(...args) {
      const state = scope.getStore()
      const outcome = await original.reload.apply(this, args)
      if (state?.rows && !state.finished && outcome && !outcome.restartReason && outcome.warnings?.length === 0)
        reconcile(this, state, state.rows)
      return outcome
    },
  }
  const shared = { members, patch }
  Object.defineProperties(manager, {
    ...Object.fromEntries(methods.map(k => [k, { value: patch[k], configurable: true, writable: true }])),
    [key]: { value: shared, configurable: true },
  })
  return shared
}

export function attach(manager: Manager, registration: Registration): () => void {
  const existing = Object.getOwnPropertyDescriptor(manager, key)?.value as ReturnType<typeof install> | undefined
  const shared = existing ?? install(manager)
  shared.members.add(registration)
  return () => {
    if (!shared.members.delete(registration) || shared.members.size)
      return
    for (const k of methods) {
      if (Object.getOwnPropertyDescriptor(manager, k)?.value === shared.patch[k])
        Reflect.deleteProperty(manager, k)
    }
    if (Object.getOwnPropertyDescriptor(manager, key)?.value === shared)
      Reflect.deleteProperty(manager, key)
  }
}
