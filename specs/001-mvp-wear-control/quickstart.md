# Quickstart & Validation Guide: Electron Portable MVP

**Feature**: `001-mvp-wear-control`  
**Target Artifact**: Portable Windows Electron application (`release/SlurryPipeline-Portable.exe` + unpacked `release/win-unpacked/`)

---

## 1. Prerequisites

- Windows 10/11 (x64)
- Node.js 20+ (verified with Node `v26.5.1` / npm `12.0.2`)
- Local vendored UI Kit tarball present at `reactuikit-mcp-master/reactuikit-mcp-master/vendor/svs-react-ui-13.5.0.tgz` (or copied into `app/vendor/svs-react-ui-13.5.0.tgz` for self-contained builds)

---

## 2. Development & Verification Commands (Target `app/` Workspace)

```powershell
# 1. Install dependencies (outside sandbox on Windows if registry needed)
npm --prefix app install

# 2. TypeScript strict check (main + preload + renderer + domain)
npm --prefix app run typecheck

# 3. Run unit & integration test suite with >= 80% coverage gate on domain core & parser
npm --prefix app run test:coverage

# 4. Run Electron app in local dev mode (hot-reload renderer + local ./portable-data/pulpopipes.db)
npm --prefix app run dev

# 5. Build production bundles (renderer Vite + main/preload esbuild)
npm --prefix app run build

# 6. Package Windows Portable executable (.exe) + unpacked portable folder
npm --prefix app run dist:portable
```

---

## 3. End-to-End Validation Scenarios

1. **Portable First Launch & Persistence**:
   - Copy `release/SlurryPipeline-Portable.exe` (or `release/win-unpacked/`) into an empty folder `C:\Temp\PulpopipesTest\`.
   - Launch `.exe` — app opens directly into **«Матрица состояния пульповодов»** without a password gate.
   - Verify `C:\Temp\PulpopipesTest\data\pulpopipes.db` is created automatically with 25 Regulation pipelines pre-seeded in «Оборудование».
   - Hover the top-right user avatar — verify full name, login, and active role tooltip.
   - Close and relaunch `.exe` — verify all changes persist.

2. **Excel Ingestion & Adequacy Deviations (`FR-016…FR-022`, `CR-4`)**:
   - Open **«Загрузка Excel»** → select shop-floor `.xlsx` file (`замеры пульповодов рабочая_пример.xlsx`).
   - Verify service sheets (`Лист1`, `накопит таблица`, empty `ПВ № 12`) are skipped with clear reasons, merged cells expand, and calculation status updates across all loaded pipelines.
   - Re-import a second measurement with an intentional drop `> 1.5 mm` — verify the **Отклонения от прогноза** block highlights the exact pipe, point, $\Delta$, and direction.

3. **Calculation Accuracy (`SC-003`, `SC-004`)**:
   - Automated Vitest suite verifies all reference scenarios (`A-7`, `A-8`, `A-9`, `A-18…A-23h`): half-step angles (`CR-1`), sector rates (`CR-2`), corner multiplier (`CR-5`), 3-year OLS regression (`CR-6`), 180° pre-turn alignment (`T.1 ↔ T.5`), skipped-year fallback, multiple-turn error, and non-measurable pipe scheduling.

4. **Manual Point Edit (`CR-3`) & Hierarchy Drag-and-Drop (`FR-008`)**:
   - Open a pipe passport Drawer → edit point `Т.4` without a reason → verify validation error blocks save. Enter a reason → verify immediate recalculation and preserved original Excel value.
   - Open **«Оборудование»** → drag a pipe row onto another picket row → verify pipe transfers with full measurement & repair history intact, then click **«Отменить перенос»** to restore.
   - Attempt to delete a non-empty picket → verify delete-protection modal lists child pipes and blocks normal deletion until cascade confirmation.

5. **Dictionaries, RBAC & SVS UI Kit Audit**:
   - In **«Толщины и уровни»**, enter `разворот < замена` → verify inline validation blocks saving.
   - In **«Роли и доступ»**, switch active user to role **«Просмотр»** → verify all add/edit/delete/upload controls disappear and direct IPC write attempts return `FORBIDDEN_ROLE`.
   - Run `review_ui_kit_usage` via SVS UI Kit MCP → `status: "pass"`, `0` high/medium findings, `0` `.svs-*` private selectors.
