import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const srcDir = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(srcDir, '..')
const repoRoot = path.resolve(outDir, '..', '..', '..')
const builderDir = path.join(repoRoot, 'specs', '001-mvp-wear-control', 'prototypes', '_builder')
const builderNodeModules = path.join(builderDir, 'node_modules')

const { build } = await import(pathToFileURL(path.join(builderNodeModules, 'vite', 'dist', 'node', 'index.js')).href)
const { default: react } = await import(
  pathToFileURL(path.join(builderNodeModules, '@vitejs/plugin-react', 'dist', 'index.js')).href
)
const { viteSingleFile } = await import(
  pathToFileURL(path.join(builderNodeModules, 'vite-plugin-singlefile', 'dist', 'esm', 'index.js')).href
)

const tmpDir = path.join(builderDir, '.tmp-v2-entry')
const tmpHtml = path.join(tmpDir, 'v2-customer-feedback-prototype.html')
const stageOut = path.join(builderDir, '.tmp-v2-dist')

fs.rmSync(tmpDir, { recursive: true, force: true })
fs.mkdirSync(tmpDir, { recursive: true })

for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith('.ts') || file.endsWith('.tsx') || file.endsWith('.css')) {
    fs.copyFileSync(path.join(srcDir, file), path.join(tmpDir, file))
  }
}

fs.writeFileSync(
  tmpHtml,
  `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Макет v2 (002-customer-feedback-v1) — Подсветка изменений | SVS UI Kit</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="./entry.tsx"></script>
</body>
</html>
`,
  'utf-8',
)

try {
  await build({
    root: builderDir,
    configFile: false,
    plugins: [react(), viteSingleFile()],
    build: {
      outDir: stageOut,
      emptyOutDir: true,
      assetsInlineLimit: 100000000,
      cssCodeSplit: false,
      rollupOptions: {
        input: tmpHtml,
      },
    },
    logLevel: 'warn',
  })

  const built = path.join(stageOut, '.tmp-v2-entry', 'v2-customer-feedback-prototype.html')
  const fallback = path.join(stageOut, 'v2-customer-feedback-prototype.html')
  const source = fs.existsSync(built) ? built : fallback
  const dest = path.join(outDir, 'v2-customer-feedback-prototype.html')
  fs.copyFileSync(source, dest)
  const sizeKb = (fs.statSync(dest).size / 1024).toFixed(0)
  console.log(`Built standalone HTML prototype: ${dest} (${sizeKb} KB)`)
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true })
  fs.rmSync(stageOut, { recursive: true, force: true })
}
