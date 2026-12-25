# Quickstart & Validation Guide: `002-customer-feedback-v1`

**Feature**: `002-customer-feedback-v1`  
**Workspace**: `app/`  
**Prerequisites**: Node.js 20+, installed dependencies in `app/node_modules`.

---

## 1. Automated Verification Commands

```powershell
# Type-check Main, Preload, Domain & Renderer (strict TS, no enum)
npm --prefix app run typecheck

# Unit + Integration tests with domain coverage gate (>= 80%)
npm --prefix app run test:coverage

# Production build & portable Windows Electron package
npm --prefix app run build
npm --prefix app run dist:portable
```

**SVS UI Kit MCP Compliance Gate (mandatory after UI edits)**:
1. Call `review_ui_kit_usage` on `app/src/renderer/` → expect `status: "pass"`, `0` high/medium findings, `0` `.svs-*` private selectors, `0` `svs-react-ui/dist/src` imports.
2. Call `get_visual_qa_checklist` and verify desktop/tablet/mobile layouts + light/dark themes + empty/loading/error states.

---

## 2. End-to-End Acceptance Scenarios

### Scenario A: KPI Panel, Emergency Threshold & 24-Month Chart (`US1`, `SC-001`)
1. Open **«Толщины и уровни»**, verify column **«Аварийная, мм»** (`К-1: 4,0`, `К-2: 3,0`, `К-3: 3,0`). Try saving `Аварийная > Замена` → verify Russian validation error blocks save.
2. Open **«Матрица состояния»**:
   - Confirm exactly 5 KPI cards: **Требуется замена** (+ аварийных), **Требуется разворот**, **Эксплуатация** (+ замены/развороты в ближайшие X мес.), **Вероятность ошибки замеров** (+ отрицательная динамика), **Замеры в текущем году** (`%` и `X из Y` по измеряемым без бандажей).
   - Confirm card and tab **«По истории замеров»** are gone.
   - Confirm collapsible 24-month grouped bar chart (**Разворот** / **Замена**) renders with crisp native UI typography (no oversized SVG fonts), collapses/expands via «Скрыть график» / «Показать график», highlights series on legend interaction, shows hover popovers, and **clicking any month filters the Matrix table below** to pipes due in that month (M0 includes overdue).

### Scenario B: Simplified Matrix, Numeric Order & Due Date Inheritance (`US2`, `SC-002`)
1. On **«Матрица состояния»**, verify **no** «Действия» column, **no** «Добавить объект» button, and **no** «Сортировка: по критичности» selector.
2. Verify `ПВ 1 → ПВ 2 → ПВ 10`, `ПК 0 → ПК 2 → ПК 10`, `1,0,1 → 1,0,2 → 1,0,10` order across both Matrix and **«Оборудование»**.
3. Collapse a picket/line/pipeline → verify «Срок ТОиР» shows earliest child `ММ.ГГГГ` (or `—` if no data), never «Срочно» / «По плану».
4. Verify bandages (`Бандаж №1`, `Бандаж №2`) are hidden in Matrix by default and visible in **«Оборудование»**.

### Scenario C: Transparent Pipe Passport & Inline Attributes (`US3`, `SC-003`)
1. Click any pipe label in Matrix → Passport Drawer opens directly.
2. Verify default view is **«Прогноз на текущую дату (ДД.ММ.ГГГГ)»**, showing projected polar diagram and table (`Последний замер`, `Скорость`, `Прогноз на сегодня`), and top summary displays both `Мин. толщина (прогноз на ДД.ММ.ГГГГ)` with limiting point `Т.k` / rate `V_k` and `Последний замер (ДД.ММ.ГГГГ)`.
3. Switch selector to historical measurement → verify raw measurement renders and CR-3 edit works.
4. Open **«Атрибуты»** tab inside Passport (no popup modal) → edit length/flags/coordinates/«История замен и разворотов (М / Р)» → save → verify immediate recalculation.

### Scenario D: Excel Import Hardening, Skipped Export, Rollback & Template (`US4`, `SC-004`)
1. On **«Загрузка Excel»**, open **«Структура шаблона v2»** preview (Sheet 1 `Инструкция`, Sheet 2 `ПВ 1`), click **«Скачать шаблон Excel (v2)»** → save `.xlsx` → re-import it in default `strict_v2` mode → confirm `0` skipped rows and Sheet 1 `Инструкция` skipped cleanly.
2. Import a shop-floor file with multiple bandages, non-merged dates, `22г.`/`23г.` repair columns, and `> 20` malformed rows:
   - Verify all valid pipes load (not collapsed to bandages) and bandages are numbered `Бандаж №1, №2…`.
   - Verify skipped rows table paginates all rows and **«Выгрузить пропущенные строки»** exports the full list.
3. Click **«Удалить загрузку»** in Upload Journal → verify preview modal counts → confirm → verify measurements and auto-created pipes are removed and Matrix reverts cleanly.

### Scenario E: Per-Pipeline Wear Rate & Flexible Sector Editor (`US5`, `SC-005`)
1. On **«Износ и профили»**, set distinct wear rates for `ПВ 1` and `ПВ 2` → save → verify recalculation in passports.
2. Add custom degree sectors (`0°–360°` coverage validation), switch `N` between `8`, `16`, `24`, click points on the SVG circle to override a point's factor → save → verify updated `V_i` in Pipe Passport.
