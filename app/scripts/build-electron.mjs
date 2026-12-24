import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(appDir, 'dist-electron')

fs.mkdirSync(outDir, { recursive: true })

await build({
  entryPoints: [path.join(appDir, 'electron/main/index.ts')],
  outfile: path.join(outDir, 'main.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron', 'sql.js', 'exceljs', 'zod'],
  sourcemap: false,
})

await build({
  entryPoints: [path.join(appDir, 'electron/preload/index.ts')],
  outfile: path.join(outDir, 'preload.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  sourcemap: false,
})

// Copy sql-wasm.wasm next to main.cjs
const wasmSrc = path.join(appDir, 'node_modules/sql.js/dist/sql-wasm.wasm')
if (fs.existsSync(wasmSrc)) {
  fs.copyFileSync(wasmSrc, path.join(outDir, 'sql-wasm.wasm'))
}

// Copy SQL migrations next to main.cjs
const migSrcDir = path.join(appDir, 'electron/migrations')
const migDstDir = path.join(outDir, 'migrations')
fs.mkdirSync(migDstDir, { recursive: true })
for (const file of fs.readdirSync(migSrcDir)) {
  if (file.endsWith('.sql')) {
    fs.copyFileSync(path.join(migSrcDir, file), path.join(migDstDir, file))
  }
}

console.log('Electron main + preload + assets built cleanly into dist-electron/')
process.exit(0)
