import fs from 'node:fs'
import path from 'node:path'
import initSqlJs, { type Database, type SqlValue } from 'sql.js'

export type SqlParams = SqlValue[]

export interface RunResult {
  changes: number
  lastInsertRowid: number
}

function resolveWasmPath(): string {
  const candidates = [
    path.join(__dirname, 'sql-wasm.wasm'),
    path.join(__dirname, '../sql-wasm.wasm'),
    path.join(__dirname, '../../dist-electron/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'app/node_modules/sql.js/dist/sql-wasm.wasm'),
  ]
  for (const candidate of candidates) {
    // Handle Electron asarUnpack path automatically
    const unpacked = candidate.replace('app.asar', 'app.asar.unpacked')
    if (fs.existsSync(unpacked)) return unpacked
    if (fs.existsSync(candidate)) return candidate
  }
  return require.resolve('sql.js/dist/sql-wasm.wasm')
}

export class PortableDatabase {
  private readonly db: Database
  public readonly filePath: string
  private inTransaction = false
  private dirty = false

  private constructor(db: Database, filePath: string) {
    this.db = db
    this.filePath = filePath
    this.db.run('PRAGMA foreign_keys = ON;')
  }

  public static async open(filePath: string): Promise<PortableDatabase> {
    const wasmPath = resolveWasmPath()
    const wasmBuf = fs.readFileSync(wasmPath)
    const wasmBinary = wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength)
    const SQL = await initSqlJs({ wasmBinary })

    let initialBytes: Uint8Array | undefined
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      if (fs.existsSync(filePath)) {
        initialBytes = new Uint8Array(fs.readFileSync(filePath))
      }
    }

    const db = initialBytes ? new SQL.Database(initialBytes) : new SQL.Database()
    return new PortableDatabase(db, filePath)
  }

  public exec(sql: string): void {
    this.db.run(sql)
    this.dirty = true
    if (!this.inTransaction) {
      this.flush()
    }
  }

  public all<T extends Record<string, unknown>>(sql: string, params: SqlParams = []): T[] {
    const stmt = this.db.prepare(sql)
    try {
      stmt.bind(params)
      const rows: T[] = []
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T)
      }
      return rows
    } finally {
      stmt.free()
    }
  }

  public get<T extends Record<string, unknown>>(sql: string, params: SqlParams = []): T | null {
    const rows = this.all<T>(sql, params)
    return rows[0] ?? null
  }

  public run(sql: string, params: SqlParams = []): RunResult {
    const stmt = this.db.prepare(sql)
    try {
      stmt.run(params)
    } finally {
      stmt.free()
    }
    const changes = this.db.getRowsModified()
    const row = this.get<{ id: number }>('SELECT last_insert_rowid() AS id')
    this.dirty = true
    if (!this.inTransaction) {
      this.flush()
    }
    return {
      changes,
      lastInsertRowid: Number(row?.id ?? 0),
    }
  }

  public transaction<T>(fn: () => T): T {
    if (this.inTransaction) {
      return fn()
    }
    this.inTransaction = true
    this.db.run('BEGIN IMMEDIATE;')
    try {
      const result = fn()
      this.db.run('COMMIT;')
      this.inTransaction = false
      this.flush()
      return result
    } catch (err) {
      this.db.run('ROLLBACK;')
      this.inTransaction = false
      throw err
    }
  }

  public flush(): void {
    if (this.filePath === ':memory:' || !this.dirty) return
    const data = this.db.export()
    const tmpPath = `${this.filePath}.tmp`
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
    fs.writeFileSync(tmpPath, Buffer.from(data))
    fs.renameSync(tmpPath, this.filePath)
    this.dirty = false
  }

  public close(): void {
    this.flush()
    this.db.close()
  }
}
