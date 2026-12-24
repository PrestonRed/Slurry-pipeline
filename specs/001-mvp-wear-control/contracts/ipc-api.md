# IPC API Contract: Electron Main ↔ Preload ↔ Renderer (`window.slurryApi`)

**Feature**: `001-mvp-wear-control`  
**Transport**: Electron `ipcMain.handle` / `ipcRenderer.invoke` via `contextBridge.exposeInMainWorld('slurryApi', ...)`  
**Validation**: Every request payload is validated in Main process using **Zod** schemas; every response uses a unified result envelope or domain error `{ code, message, details }`.

---

## 1. Error Contract

Every IPC call rejects or returns standardized error objects without stack traces or raw SQL:

```ts
export interface AppErrorDto {
  code:
    | 'VALIDATION_ERROR'
    | 'FORBIDDEN_ROLE'
    | 'NOT_FOUND'
    | 'CONFLICT_DUPLICATE'
    | 'DELETE_HAS_CHILDREN'
    | 'FILE_INVALID'
    | 'INTERNAL_ERROR'
  message: string // Russian user-facing message
  details?: Record<string, unknown>
}
```

---

## 2. Session, Users & RBAC Channels (`auth:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `auth:getState` | any | `void` | `{ currentUser: UserDto, users: UserDto[], adGroups: AdGroupDto[], dbPath: string }` |
| `auth:switchCurrentUser` | any | `{ userId: number }` | `{ currentUser: UserDto }` |
| `auth:createLocalUser` | `admin` | `{ login, full_name, role: 'editor' \| 'viewer' \| 'admin' }` | `UserDto` |
| `auth:toggleLocalUser` | `admin` | `{ userId: number, is_active: boolean }` | `UserDto` |
| `auth:updateAdGroupMapping` | `admin` | `{ id: number, role: Role }` | `AdGroupDto` |

*Portable MVP rule*: App opens immediately using the persisted `currentUser` (`is_current = 1`, seeded as `Администратор` on first run) with zero blocking login screen. Service layer enforces `role` on every mutating IPC channel (`FORBIDDEN_ROLE` if `viewer` attempts writes or non-`admin` edits access settings).

---

## 3. Matrix & Pipe Passport Channels (`matrix:*`, `pipe:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `matrix:getOverview` | any | `{ filter?: StatusFilter, search?: string, sortBy?: 'criticality' \| 'name' }` | `{ kpi: MatrixKpiDto, pipelines: PipelineTreeNodeDto[] }` |
| `pipe:getPassport` | any | `{ pipeId: number }` | `PipePassportDto` (attributes, repairs, status, warnings, all historical measurements + points) |
| `pipe:editPoint` | `editor+` | `{ measurementId: number, pointIndex: number, thicknessMm: number \| null, reason: string }` | `PipePassportDto` (recalculated) |
| `pipe:addMeasurement` | `editor+` | `{ pipeId: number, measuredAt: string, points: (number \| null)[], protectFromImport: boolean, reason?: string }` | `PipePassportDto` (recalculated) |
| `pipe:deleteMeasurement` | `editor+` | `{ measurementId: number, reason: string }` | `PipePassportDto` (recalculated) |
| `pipe:toggleProtectMeasurement` | `editor+` | `{ measurementId: number, protectFromImport: boolean }` | `PipePassportDto` |

---

## 4. Equipment Hierarchy CRUD & Drag-and-Drop (`equipment:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `equipment:getTree` | any | `void` | `{ pipelines: EquipmentPipelineDto[], regulationCatalog: RegulationPipelineSeedDto[] }` |
| `equipment:createObject` | `editor+` | `{ level: 'pv' \| 'line' \| 'picket' \| 'pipe', pvName, lineName, picketName, pipeLabel, groupCode, lengthM, initThicknessMm?, isCorner, isCrossing, isBandage, isMeasurable, initialRepair? }` | `{ createdPipeId: number }` |
| `equipment:updatePipe` | `editor+` | `{ pipeId: number, pvName, lineName, picketName, label, groupCode, lengthM, isCorner, isCrossing, isBandage, isMeasurable, addRepairRaw? }` | `PipePassportDto` |
| `equipment:transferPipe` | `editor+` | `{ pipeId: number, targetPicketId: number }` | `{ movedPipeId: number, undoToken: string }` |
| `equipment:movePicket` | `editor+` | `{ picketId: number, targetLineId: number }` | `{ movedPicketId: number, pipesMoved: number, undoToken: string }` |
| `equipment:moveLine` | `editor+` | `{ lineId: number, targetPipelineId: number }` | `{ movedLineId: number, pipesMoved: number, undoToken: string }` |
| `equipment:undoMove` | `editor+` | `{ undoToken: string }` | `{ restored: boolean }` |
| `equipment:deleteNode` | `editor+` | `{ level: 'pv' \| 'line' \| 'picket' \| 'pipe', id: number, cascade?: boolean }` | `{ deleted: boolean, dependencies?: { pipesCount: number, sampleLabels: string[] } }` |

*Delete guard (`FR-008`)*: Calling `equipment:deleteNode` with `cascade: false` on a non-empty node returns `DELETE_HAS_CHILDREN` with dependency count and sample child labels without deleting anything.

---

## 5. Excel Import & Journal (`import:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `import:pickExcelFile` | `editor+` | `void` | `{ canceled: boolean, filePath?: string, fileName?: string, fileSizeBytes?: number }` |
| `import:runExcelImport` | `editor+` | `{ filePath: string, overwriteManual: boolean, autoCreatePipelines: boolean }` | `UploadReportDto` (per-sheet stats, skipped rows, overwritten manual edits, `CR-4` deviations) |
| `import:getLogs` | any | `void` | `UploadLogSummaryDto[]` |
| `import:getLogDetail` | any | `{ uploadLogId: number }` | `UploadReportDto` |

---

## 6. Dictionaries & Recalculation (`dict:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `dict:getWearConfig` | any | `void` | `{ overrides: WearOverrideDto[], settings: WearSettingsDto, sectors: SectorProfileDto[], featureFactors: FeatureFactorDto[] }` |
| `dict:saveWearConfig` | `editor+` | `{ overrides, settings, sectors, featureFactors }` | `{ recalculatedPipes: number }` |
| `dict:getThresholds` | any | `void` | `{ groups: CriticalityGroupDto[], levels: CriticalityLevelDto[] }` |
| `dict:saveThresholds` | `editor+` | `{ groups: CriticalityGroupDto[], levels: CriticalityLevelDto[] }` | `{ recalculatedPipes: number }` |

*Validation (`FR-010`)*: `dict:saveThresholds` rejects with `VALIDATION_ERROR` if any group has `turn_thickness_mm < replace_thickness_mm`. Every `dict:save*` triggers atomic recalculation of all affected `pipe_statuses`.
