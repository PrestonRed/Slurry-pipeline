import { app, BrowserWindow, session } from 'electron'
import path from 'node:path'
import { AccessDao } from '../dao/accessDao'
import { PortableDatabase } from '../dao/database'
import { DictionaryDao } from '../dao/dictionaryDao'
import { EquipmentDao } from '../dao/equipmentDao'
import { MeasurementDao } from '../dao/measurementDao'
import { runMigrations } from '../migrations/runner'
import { AccessService } from '../services/accessService'
import { DictionaryService } from '../services/dictionaryService'
import { EquipmentService } from '../services/equipmentService'
import { ExcelImportService } from '../services/excelImportService'
import { MeasurementService } from '../services/measurementService'
import { RbacGuard } from '../services/rbacGuard'
import { RecalculationService } from '../services/recalculationService'
import { seedStarterSampleIfEmpty } from '../services/starterSeed'
import { registerIpcHandlers } from './ipc/registerHandlers'
import { logger } from './logger'

let mainWindow: BrowserWindow | null = null
let dbInstance: PortableDatabase | null = null

function resolvePortableDbPath(): string {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR
  if (portableDir) {
    return path.join(portableDir, 'data', 'pulpopipes.db')
  }
  if (app.isPackaged) {
    return path.join(path.dirname(app.getPath('exe')), 'data', 'pulpopipes.db')
  }
  return path.resolve(process.cwd(), 'portable-data', 'pulpopipes.db')
}

async function createWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: 'Пульповоды — Контроль износа',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })

  mainWindow = win
  win.on('closed', () => {
    mainWindow = null
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    await win.loadURL(devUrl)
  } else {
    await win.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

async function bootstrap(): Promise<void> {
  await app.whenReady()

  // Strict CSP for packaged renderer
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:;",
        ],
      },
    })
  })

  const dbPath = resolvePortableDbPath()
  logger.info('Opening portable SQLite database', { dbPath })

  const db = await PortableDatabase.open(dbPath)
  dbInstance = db
  const applied = runMigrations(db)
  logger.info('SQLite migrations checked', { newlyApplied: applied })

  const accessDao = new AccessDao(db)
  const dictionaryDao = new DictionaryDao(db)
  const equipmentDao = new EquipmentDao(db)
  const measurementDao = new MeasurementDao(db)

  const rbac = new RbacGuard(accessDao)
  const recalc = new RecalculationService(equipmentDao, measurementDao, dictionaryDao)

  seedStarterSampleIfEmpty(equipmentDao, measurementDao, recalc)

  const services = {
    access: new AccessService(accessDao, rbac, dbPath),
    equipment: new EquipmentService(
      db,
      equipmentDao,
      measurementDao,
      accessDao,
      rbac,
      recalc,
      dictionaryDao,
    ),
    measurement: new MeasurementService(equipmentDao, measurementDao, dictionaryDao, accessDao, rbac, recalc),
    dictionary: new DictionaryService(dictionaryDao, accessDao, rbac, recalc),
    excelImport: new ExcelImportService(db, equipmentDao, measurementDao, dictionaryDao, accessDao, rbac, recalc),
  }

  registerIpcHandlers(services, () => mainWindow)
  await createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow()
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (dbInstance) {
    logger.info('Flushing and closing portable SQLite database')
    dbInstance.close()
    dbInstance = null
  }
})

void bootstrap().catch((err) => {
  logger.error('Fatal Electron startup failure', {
    error: err instanceof Error ? err.message : String(err),
  })
  app.quit()
})
