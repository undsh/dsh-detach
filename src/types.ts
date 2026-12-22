export interface Row {
  id: string
  name: string
}

export interface Entry {
  id: string
  options: Row
  parent: { tree: { ctx: { fiber: { entry?: { id: string } } } } }
}

export interface Resolution {
  profileDir: string
  entries: { name: string, scope: string, version?: string, packageDir: string, declarer?: string }[]
  bundlePlugins: { name: string, bundleDir: string }[]
}

export interface Registration extends Row {
  directory: string
  version: string
  current: () => Resolution
}

export interface Removal {
  target: string
  enabled?: boolean
  rows?: Row[]
  finished: boolean
}

export type Operation = (result: unknown) => Promise<unknown>

// Private DSH contracts. Probe capabilities instead of matching release numbers.
export interface Manager {
  change: (operation: Operation, request: { stage: string, target: string }, reason: string, ...rest: unknown[]) => unknown
  reload: (...args: unknown[]) => Promise<{ restartReason?: string, warnings: unknown[] }>
  bundleRows: (name: string) => Row[]
  listing: (only: Set<string>) => {
    name: string
    enabled: boolean
    installed: boolean
    removable: boolean
    error?: unknown
    rows: { rowId: string, moduleName: string }[]
  }[]
}
