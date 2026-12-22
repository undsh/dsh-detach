Two bundles share a plugin. Remove one. `bundle-in-use`.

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

Hooks DSH's plugin manager in memory with HMR enabled. Only skips the shared entry when another enabled bundle provides the same physical copy. Cordis restores the hooks on unload.

## License

[MIT](./LICENSE)
