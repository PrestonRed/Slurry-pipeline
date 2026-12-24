import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const builderDir = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.resolve(builderDir, '..')

const ENTRIES = [
  { id: 'target', file: 'target-mvp-prototype.html', title: 'Целевой прототип MVP — Система контроля износа пульповодов | SVS UI Kit' },
  { id: 'index', file: 'index.html', title: 'Прототипы интерфейса MVP — Контроль износа пульповодов | SVS UI Kit' },
  { id: 'variant-1', file: 'variant-1-classic-matrix-drawer.html', title: 'Вариант 1 — Классическая матрица + Drawer | SVS UI Kit' },
  { id: 'variant-2', file: 'variant-2-master-detail-splitter.html', title: 'Вариант 2 — Инженерный Split-View (TreeMenu + Splitter) | SVS UI Kit' },
  { id: 'variant-3', file: 'variant-3-picket-track-visual.html', title: 'Вариант 3 — Визуальная трасса пикетов (ICK Theme) | SVS UI Kit' },
  { id: 'variant-4', file: 'variant-4-operator-dark-console.html', title: 'Вариант 4 — Диспетчерский пульт (SVS Dark Theme) | SVS UI Kit' },
  { id: 'variant-5', file: 'variant-5-workspace-hub-tabs.html', title: 'Вариант 5 — Модульный рабочий стол ТОиР (4 вкладки) | SVS UI Kit' },
]

const filterIds = process.argv.slice(2)
const TARGET_ENTRIES = filterIds.length > 0 ? ENTRIES.filter((e) => filterIds.includes(e.id)) : ENTRIES

const tmpHtmlDir = path.join(builderDir, '.tmp-entries')
fs.mkdirSync(tmpHtmlDir, { recursive: true })

for (const entry of TARGET_ENTRIES) {
  const htmlPath = path.join(tmpHtmlDir, entry.file)
  fs.writeFileSync(
    htmlPath,
    `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${entry.title}</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/entries/${entry.id}.tsx"></script>
</body>
</html>
`,
    'utf-8',
  )

  const stageOut = path.join(builderDir, '.tmp-dist', entry.id)
  console.log(`\n>>> Building ${entry.file} ...`)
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
        input: htmlPath,
      },
    },
    logLevel: 'warn',
  })

  const builtHtml = path.join(stageOut, '.tmp-entries', entry.file)
  const fallbackHtml = path.join(stageOut, entry.file)
  const source = fs.existsSync(builtHtml) ? builtHtml : fallbackHtml
  if (!fs.existsSync(source)) {
    throw new Error(`Built HTML not found for ${entry.file} at ${source}`)
  }
  fs.copyFileSync(source, path.join(outDir, entry.file))
  const sizeKb = (fs.statSync(path.join(outDir, entry.file)).size / 1024).toFixed(0)
  console.log(`<<< Wrote ${entry.file} (${sizeKb} KB)`)
}

fs.rmSync(tmpHtmlDir, { recursive: true, force: true })
fs.rmSync(path.join(builderDir, '.tmp-dist'), { recursive: true, force: true })
console.log('\nAll 7 standalone SVS UI Kit HTML files built successfully!')
process.exit(0)
