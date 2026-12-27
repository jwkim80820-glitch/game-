import { build } from 'esbuild'
await build({
  entryPoints: ['server.mjs'],
  outfile: 'runtime.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  external: ['ws'],
})
