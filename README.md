<h1 align='center'>
<samp>dsh-detach</samp>
</h1>

<p align='center'>
  <samp>Remove the bundle. Keep the shared plugin.</samp>
<br>
<br>
<a href='https://www.npmjs.com/package/dsh-detach'>
<img src='https://img.shields.io/npm/v/dsh-detach?color=333&labelColor=555&style=flat-square' alt='version'/>
</a>
</p>

## Why?

DSH can block a bundle’s removal with `bundle-in-use` when another bundle keeps a shared plugin running. `dsh-detach` lets you remove the bundle if the other one still provides the same copy of the plugin.

## Usage

In the **shared plugin** (Host only):

```bash
pnpm add dsh-detach
```

```ts
import type { Context } from '@deepseek-ai/cordis'
import { detach } from 'dsh-detach'

export function apply(ctx: Context) {
  detach(ctx)
}
```

No changes to consuming bundles. No separate plugin to install.

Requires HMR. Cordis restores the plugin manager’s original methods on unload.

## License

[MIT](./LICENSE)
