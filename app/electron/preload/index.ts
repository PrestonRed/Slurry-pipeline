import { contextBridge, ipcRenderer } from 'electron'

const ALLOWED_CHANNELS = [
  'auth:getState',
  'auth:switchCurrentUser',
  'auth:createLocalUser',
  'auth:toggleLocalUser',
  'auth:updateAdGroupMapping',
  'matrix:getOverview',
  'pipe:getPassport',
  'pipe:editPoint',
  'pipe:addMeasurement',
  'pipe:deleteMeasurement',
  'pipe:toggleProtectMeasurement',
  'equipment:getTree',
  'equipment:createObject',
  'equipment:updatePipe',
  'equipment:transferPipe',
  'equipment:movePicket',
  'equipment:moveLine',
  'equipment:undoMove',
  'equipment:deleteNode',
  'import:pickExcelFile',
  'import:runExcelImport',
  'import:getLogs',
  'import:getLogDetail',
  'import:previewDeleteUpload',
  'import:deleteUpload',
  'import:exportSkippedRows',
  'import:downloadTemplate',
  'dict:getWearConfig',
  'dict:saveWearConfig',
  'dict:getThresholds',
  'dict:saveThresholds',
] as const

type AllowedChannel = (typeof ALLOWED_CHANNELS)[number]
const CHANNEL_SET = new Set<string>(ALLOWED_CHANNELS)

contextBridge.exposeInMainWorld('slurryApi', {
  invoke: (channel: AllowedChannel, payload?: unknown) => {
    if (!CHANNEL_SET.has(channel)) {
      return Promise.reject(new Error(`Disallowed IPC channel: ${String(channel)}`))
    }
    return ipcRenderer.invoke(channel, payload)
  },
})
