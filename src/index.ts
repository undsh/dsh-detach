import type { Context } from '@deepseek-ai/cordis'
import type { Entry, Manager, Resolution } from './types.js'
import { attach } from './manager.js'
import { register } from './ownership.js'

/** Call in the shared plugin's Host apply(). Cordis owns cleanup. */
export function detach(ctx: Context): void {
  const entry = (ctx.fiber as { entry?: Entry }).entry
  if (!entry?.options || entry.parent?.tree?.ctx?.fiber?.entry?.id !== 'include')
    return
  ctx.inject(['pluginManager', 'pluginPackages', 'hmr'], (child) => {
    const host = child as Context & { pluginManager: Manager, pluginPackages: { resolution: Resolution } }
    child.effect(() => {
      try {
        const registration = register(entry.options, () => host.pluginPackages.resolution)
        if (registration)
          return attach(host.pluginManager, registration)
      }
      catch (error) {
        child.logger.warn('dsh-detach: keeping default removal checks', error)
      }
      return () => {}
    })
  })
}
