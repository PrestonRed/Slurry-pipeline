import fs from 'node:fs'
import path from 'node:path'
import type { PortableDatabase } from '../dao/database'

function resolveMigrationsDir(): string {
  const candidates = [
    path.join(__dirname, 'migrations'),
    path.join(__dirname, '../migrations'),
    path.resolve(process.cwd(), 'electron/migrations'),
    path.resolve(process.cwd(), 'app/electron/migrations'),
  ]
  for (const candidate of candidates) {
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked')
    if (fs.existsSync(unpacked) && fs.readdirSync(unpacked).some((f) => f.endsWith('.sql'))) {
      return unpacked
    }
    if (fs.existsSync(candidate) && fs.readdirSync(candidate).some((f) => f.endsWith('.sql'))) {
      return candidate
    }
  }
  throw new Error('SQL migrations directory not found.')
}

/**
 * Runs all unapplied forward-only SQL migrations in lexicographical order.
 */
export function runMigrations(db: PortableDatabase, customDir?: string): string[] {
  const dir = customDir ?? resolveMigrationsDir()
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL);',
  )

  const applied = new Set(
    db.all<{ version: string }>('SELECT version FROM schema_migrations').map((r) => r.version),
  )

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .toSorted((a, b) => a.localeCompare(b))

  const newlyApplied: string[] = []

  for (const file of files) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(dir, file), 'utf-8')
    db.transaction(() => {
      db.exec(sql)
      db.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
        file,
        new Date().toISOString(),
      ])
    })
    newlyApplied.push(file)
  }

  return newlyApplied
}
