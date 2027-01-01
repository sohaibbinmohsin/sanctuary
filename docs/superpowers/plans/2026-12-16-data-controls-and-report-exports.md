# Data Controls & Report Exports (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Settings' single "Download my records" button with an admin-only Data Controls page (`/settings/data`) supporting full/filtered exports with live progress, add a 4-sheet Report Excel (`.xlsx`) export, add an Urdu-capable Individual Case PDF export on `/reports/:id`, and ensure admin report screens render Urdu text cleanly.

**Architecture:** Client-side, lazy-loaded generation reading from local PowerSync SQLite (`wa-sqlite`) and fetching R2 media with local-cache-first fallback and chunked progress updates. Excel workbooks use lazy-loaded `exceljs`, ZIP archives extend `jszip`, and Case PDFs render an off-screen A4 HTML dossier (`dir="auto"`) captured via `html-to-image` into lazy-loaded `jspdf`.

**Tech Stack:** React 19, TypeScript, PowerSync (`@powersync/web`), `jszip`, `exceljs`, `jspdf`, `html-to-image`, Vitest + Testing Library.

**Spec:** [2026-12-16-data-controls-and-report-exports-design.md](file:///home/antigravity/sohaibbinmohsin/worktrees/sanctuary-data-controls/docs/superpowers/specs/2026-12-16-data-controls-and-report-exports-design.md)

## Global Constraints

- **Admin-only access:** Gate `/settings/data`, the Data Controls link in `SettingsScreen.tsx`, Report Excel export on `/reports`, and Case PDF export on `/reports/:id` to `member?.role === 'admin'`.
- **Full unredacted PII for admins:** Include `reporter_name`, `reporter_phone`, and `reporter_cnic` in full in Case PDFs, Report Excel exports, and Data Controls archives.
- **Lazy-loaded heavy libraries:** Never statically import `exceljs` or `jspdf` in initial route chunks; use dynamic `import()`.
- **Offline resilience:** Local SQLite data must always export offline; uncached remote R2 photos must be skipped gracefully and reported in the completion summary without failing the export.
- **Urdu / RTL support:** Case PDFs and admin report screens (`ReportsListScreen`, `ReportDetailScreen`, `ReportTimelineCard`, `ReportFactsGrid`) must apply `dir="auto"` on user-entered text fields so Urdu script renders cleanly.

## Review Focus

1. **Empty dataset / zero-row filter results:** Exporting when filters match 0 reports or 0 records must still produce a valid `.xlsx` (with `Summary` + empty headered sheets) or `.zip` (with `manifest.json`) without crashing.
2. **Offline / missing R2 photos during PDF or ZIP export:** When `fetch` fails or returns non-OK for R2 media, `fetchExportMedia` and `exportCasePdf` must skip the missing photo, record it in `skipped`, and still complete the download.
3. **Non-admin role (`staff` / `volunteer`) access:** Navigating directly to `/settings/data` or viewing `/reports` / `/reports/:id` as non-admin must hide export buttons and block export execution.
4. **Mixed Urdu + English strings in CSV/Excel/PDF:** Special characters, commas, newlines, quotes, and Urdu UTF-8 characters must round-trip cleanly in CSV (`escapeCsvField`), Excel cells, and PDF HTML templates.
5. **Single-case PDF multi-page overflow:** A case with long legal notes and multiple attached photos must paginate cleanly across A4 pages in `jspdf` rather than clipping at page 1.

---

### Task 1: Extend CSV Exporters, Media Fetcher & ZIP Archive Builder

**Files:**
- Modify: `src/shared/lib/export/csv.ts`
- Create: `src/shared/lib/export/mediaFetch.ts`
- Create: `src/shared/lib/export/archiveBuilder.ts`
- Test: `tests/unit/shared/csv.test.ts`
- Test: `tests/unit/shared/archiveBuilder.test.ts`

**Interfaces:**
- Consumes: `getCachedPhotoBlob` / `getCachedProofBlob` / `publicPhotoUrl` from `@/shared/lib/r2/upload` (or local photo cache helpers).
- Produces:
  - `rescueReportsToCsv(rows: RescueReportCsvRow[]): string`
  - `checklistsToCsv(rows: ChecklistCsvRow[]): string`
  - `animalRelationshipsToCsv(rows: AnimalRelationshipCsvRow[]): string`
  - `fetchExportMedia(items: ExportMediaItem[], onProgress?: (done: number, total: number) => void): Promise<{ files: ExportMediaFile[]; skipped: SkippedMediaItem[] }>`
  - `buildDataControlsZip(input: DataControlsZipInput, onProgress?: (phase: string, done: number, total: number) => void): Promise<Blob>`

- [ ] **Step 1: Write failing tests for new CSV formatters and archive builder**

Add tests in `tests/unit/shared/csv.test.ts` for `rescueReportsToCsv` (including full `reporter_phone`, `reporter_cnic`, and Urdu `chief_complaint` escaping) and `checklistsToCsv`. Create `tests/unit/shared/archiveBuilder.test.ts` testing `buildDataControlsZip` folder structure (`csv/`, `json/manifest.json`, `reports.xlsx`, `media/reports/`) and `fetchExportMedia` skipping failed remote URLs without throwing.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/shared/csv.test.ts tests/unit/shared/archiveBuilder.test.ts`
Expected: FAIL with missing exports (`rescueReportsToCsv`, `buildDataControlsZip`, `fetchExportMedia`).

- [ ] **Step 3: Implement CSV extensions, `mediaFetch.ts`, and `archiveBuilder.ts`**

- In `src/shared/lib/export/csv.ts`, add `RescueReportCsvRow`, `rescueReportsToCsv`, `ChecklistCsvRow`, `checklistsToCsv`, `AnimalRelationshipCsvRow`, and `animalRelationshipsToCsv`.
- In `src/shared/lib/export/mediaFetch.ts`, implement `fetchExportMedia` checking local cache first, falling back to `fetch(publicPhotoUrl(r2Key))` when online, yielding to the event loop between items, and returning `{ files, skipped }`.
- In `src/shared/lib/export/archiveBuilder.ts`, implement `buildDataControlsZip` writing `csv/*.csv`, `json/*.json`, `json/manifest.json`, optional `reports.xlsx`, and `media/{animals,reports,ledger}/*` into `JSZip`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/shared/csv.test.ts tests/unit/shared/archiveBuilder.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/export/ tests/unit/shared/csv.test.ts tests/unit/shared/archiveBuilder.test.ts
git commit -m "feat(export): extend CSV helpers, media fetcher, and archive zip builder"
```

---

### Task 2: 4-Sheet Collective Report Excel (`.xlsx`) Builder

**Files:**
- Modify: `package.json` (add `exceljs`)
- Create: `src/shared/lib/export/reportWorkbook.ts`
- Test: `tests/unit/shared/reportWorkbook.test.ts`

**Interfaces:**
- Consumes: `RescueReport` / linked animal & treatment row shapes.
- Produces:
  - `ReportWorkbookInput` type (`orgName`, `exportedBy`, `exportedAt`, `filtersSummary`, `reports`, `linkedAnimals`, `treatments`)
  - `buildReportWorkbook(input: ReportWorkbookInput): Promise<Blob>`

- [ ] **Step 1: Install `exceljs` and write failing test**

Install `exceljs` (`npm install exceljs`). Create `tests/unit/shared/reportWorkbook.test.ts` that calls `buildReportWorkbook` with sample reports (including Urdu `chief_complaint`, unredacted `reporter_phone`/`reporter_cnic`, linked animal, and treatment) AND an empty-reports test, then reads the returned `Blob` back with `ExcelJS` to assert:
- Exact 4 sheet names: `Summary`, `Rescue Reports`, `Linked Animals`, `Treatments`.
- `Summary` contains org name, active filter string, and status/category counts.
- `Rescue Reports` has frozen row 1 (`views[0].ySplit === 1`) and all expected columns including `reporter_phone`, `reporter_cnic`, `linked_animal_codes`, `photo_count`.
- Empty-reports input produces valid 4-sheet workbook without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/shared/reportWorkbook.test.ts`
Expected: FAIL with module not found (`reportWorkbook`).

- [ ] **Step 3: Implement `buildReportWorkbook` in `src/shared/lib/export/reportWorkbook.ts`**

Use `const ExcelJS = (await import('exceljs')).default` so `exceljs` is lazy-loaded. Create the 4 worksheets (`Summary`, `Rescue Reports`, `Linked Animals`, `Treatments`), freeze header rows, auto-fit column widths (capped at e.g. 48 chars with `wrapText: true`), and return `new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/shared/reportWorkbook.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/shared/lib/export/reportWorkbook.ts tests/unit/shared/reportWorkbook.test.ts
git commit -m "feat(export): add lazy-loaded 4-sheet rescue reports Excel builder"
```

---

### Task 3: Data Controls Query & Filter Domain

**Files:**
- Create: `src/features/settings/domain/dataControls.ts`
- Test: `tests/unit/settings/dataControlsDomain.test.ts`

**Interfaces:**
- Consumes: `AbstractPowerSyncDatabase` (`db`), `buildReportWorkbook`, `buildDataControlsZip`, `fetchExportMedia`, CSV helpers.
- Produces:
  - `DataControlsExportOptions` (`datasets`, `dateFrom`, `dateTo`, `reportStatus`, `animalStatusId`, `includeArchived`, `includeMedia`, `format: 'zip' | 'xlsx'`)
  - `DataControlsExportProgress` (`phase: string`, `done: number`, `total: number`)
  - `DataControlsExportResult` (`blob: Blob`, `filename: string`, `skippedMedia: SkippedMediaItem[]`, `counts: Record<string, number>`)
  - `runDataControlsExport(db, orgContext, options, onProgress): Promise<DataControlsExportResult>`

- [ ] **Step 1: Write failing tests for filtering and export orchestration**

Create `tests/unit/settings/dataControlsDomain.test.ts` with a mocked SQLite `db` testing:
- Date range filtering (`dateFrom`/`dateTo`) across `rescue_reports`, `animals`, `treatments`, `ledger_entries`, `checklist_checks`.
- Separate `reportStatus` and `animalStatusId` filters, plus `includeArchived` toggle.
- `format: 'xlsx'` produces `.xlsx` blob; `format: 'zip'` produces `.zip` blob with `manifest.json` and filtered media only.
- Zero-row filter results succeed cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/settings/dataControlsDomain.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/features/settings/domain/dataControls.ts`**

Implement SQLite queries with parameterized `org_id` + filter clauses, assemble `ReportWorkbookInput` when `rescue_reports` is selected, fetch linked media via `fetchExportMedia` when `includeMedia` is true, and return `DataControlsExportResult`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/settings/dataControlsDomain.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/settings/domain/dataControls.ts tests/unit/settings/dataControlsDomain.test.ts
git commit -m "feat(settings): add Data Controls query, filter, and export orchestrator"
```

---

### Task 4: Data Controls Screen (`/settings/data`) & Settings Integration

**Files:**
- Create: `src/features/settings/screens/DataControlsScreen.tsx`
- Modify: `src/features/settings/screens/SettingsScreen.tsx` (replace "Download my records" block lines 1017-1031 & remove unused `exportData` helper)
- Modify: `src/app/router.tsx` (add `/settings/data` route)
- Test: `tests/unit/settings/dataControlsScreen.test.tsx`

**Interfaces:**
- Consumes: `runDataControlsExport` from `@/features/settings/domain/dataControls`, `useCurrentMember`, `useDb`.
- Produces: Route `/settings/data` (`DataControlsScreen`).

- [ ] **Step 1: Write failing component tests for `DataControlsScreen` and admin gating**

Create `tests/unit/settings/dataControlsScreen.test.tsx` testing:
- Admin (`role: 'admin'`) sees dataset checkboxes, date range inputs, separate Report Status & Animal Status filters (shown conditionally when their dataset is checked), `Include archived` & `Include photos & attachments` toggles, format selector (`.zip` / `.xlsx`), and progress bar during export.
- Non-admin (`role: 'staff'` or `'volunteer'`) sees an admin-only notice and cannot trigger export.
- `SettingsScreen` renders a "Data controls" card linking to `/settings/data` for admins instead of the old "Download my records" button, and hides it for non-admins.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/settings/dataControlsScreen.test.tsx`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `DataControlsScreen.tsx`, update `SettingsScreen.tsx` and `router.tsx`**

- Build `DataControlsScreen.tsx` using Sanctuary's existing UI primitives (`PageHeader`, `Button`, `panel`, `stack`).
- Update `SettingsScreen.tsx` to link to `/settings/data` for admins (removing the old inline `exportData` logic).
- Register `<Route path="/settings/data" element={<DataControlsScreen />} />` in `src/app/router.tsx`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/settings/dataControlsScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/settings/screens/DataControlsScreen.tsx src/features/settings/screens/SettingsScreen.tsx src/app/router.tsx tests/unit/settings/dataControlsScreen.test.tsx
git commit -m "feat(settings): add admin-only Data Controls page at /settings/data"
```

---

### Task 5: Admin Reports List Excel Export & Urdu Support

**Files:**
- Modify: `src/features/reports/screens/ReportsListScreen.tsx`
- Modify: `src/features/reports/components/ReportTimelineCard.tsx`
- Modify: `src/features/reports/components/ReportFactsGrid.tsx`
- Test: `tests/unit/reports/reportsListExportAndUrdu.test.tsx`

**Interfaces:**
- Consumes: `buildReportWorkbook` from `@/shared/lib/export/reportWorkbook`, `useCurrentMember`, `useDb`.
- Produces: Admin-only "Export Excel" button in `ReportsListScreen.tsx` exporting the currently visible/filtered `RescueReport[]`, plus `dir="auto"` on user-entered text in `ReportTimelineCard.tsx` and `ReportFactsGrid.tsx`.

- [ ] **Step 1: Write failing tests for `/reports` Excel export and Urdu `dir="auto"`**

Create `tests/unit/reports/reportsListExportAndUrdu.test.tsx` testing:
- Admin sees "Export Excel" button on `ReportsListScreen`; clicking it invokes `buildReportWorkbook` with the currently filtered reports and active filter summary.
- Non-admin (`staff` / `volunteer`) does not see "Export Excel".
- Urdu `chief_complaint` / `location_area` / `reporter_name` in `ReportTimelineCard` and `ReportFactsGrid` render with `dir="auto"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/reportsListExportAndUrdu.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Update `ReportsListScreen.tsx`, `ReportTimelineCard.tsx`, and `ReportFactsGrid.tsx`**

- Add admin-only "Export Excel" button to `ReportsListScreen.tsx` that queries linked animals & treatments for the currently filtered `RescueReport[]` and calls `buildReportWorkbook`.
- Add `dir="auto"` to user-entered fields in `ReportTimelineCard.tsx` and `ReportFactsGrid.tsx` (plus `reports.css` line-height/unicode-bidi polish if needed).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/reportsListExportAndUrdu.test.tsx tests/unit/reports/reportsListScreen.test.tsx tests/unit/reports/reportFactsGrid.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/screens/ReportsListScreen.tsx src/features/reports/components/ReportTimelineCard.tsx src/features/reports/components/ReportFactsGrid.tsx tests/unit/reports/reportsListExportAndUrdu.test.tsx
git commit -m "feat(reports): add admin Excel export and Urdu dir=auto support on reports list"
```

---

### Task 6: Individual Case PDF (`/reports/:id`) & Detail Screen Urdu Support

**Files:**
- Modify: `package.json` (add `jspdf`)
- Create: `src/features/reports/components/CasePdfTemplate.tsx`
- Create: `src/features/reports/domain/casePdf.ts`
- Modify: `src/features/reports/screens/ReportDetailScreen.tsx`
- Test: `tests/unit/reports/casePdf.test.ts`
- Test: `tests/unit/reports/reportDetailExportAndUrdu.test.tsx`

**Interfaces:**
- Consumes: `html-to-image` (`toPng`), lazy-loaded `jspdf`, `fetchExportMedia` (for report photos & org logo).
- Produces:
  - `exportCasePdf(input: CasePdfInput): Promise<{ blob: Blob; filename: string; skippedPhotos: number }>`
  - Admin-only "Export PDF" button on `ReportDetailScreen.tsx` + `dir="auto"` on user-entered detail fields.

- [ ] **Step 1: Install `jspdf` and write failing tests**

Install `jspdf` (`npm install jspdf`). Create:
- `tests/unit/reports/casePdf.test.ts`: tests `exportCasePdf` filename (`case-<report_number>-<YYYY-MM-DD>.pdf`), multi-page slicing when content height exceeds one A4 page, and graceful handling when report photos are offline/missing.
- `tests/unit/reports/reportDetailExportAndUrdu.test.tsx`: tests admin-only "Export PDF" button visibility on `ReportDetailScreen`, hidden for non-admin, and `dir="auto"` on Urdu `chief_complaint` / `reporter_name` / `legal_notes`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/reports/casePdf.test.ts tests/unit/reports/reportDetailExportAndUrdu.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `CasePdfTemplate.tsx`, `casePdf.ts`, and update `ReportDetailScreen.tsx`**

- Build `CasePdfTemplate.tsx` as a clean A4 dossier (`794px` width, `dir="auto"` on all user-entered fields, org logo & name, report number, status, case & location, full reporter details, stage timeline, linked animal, and attached photos grid).
- Implement `exportCasePdf` in `src/features/reports/domain/casePdf.ts`: mount/render template off-screen, resolve photos via `fetchExportMedia` (skipping missing offline photos with a visible placeholder), capture via `html-to-image` `toPng`, slice across A4 pages in lazy-loaded `jspdf`, and trigger download.
- Update `ReportDetailScreen.tsx` with admin-only "Export PDF" button and `dir="auto"` on user-entered fields.

- [ ] **Step 4: Run tests and full build/typecheck**

Run: `npx vitest run tests/unit/reports/casePdf.test.ts tests/unit/reports/reportDetailExportAndUrdu.test.tsx tests/unit/reports/reportDetailScreen.test.tsx && npm run build`
Expected: All tests PASS and `tsc -b && vite build` succeeds cleanly.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/features/reports/components/CasePdfTemplate.tsx src/features/reports/domain/casePdf.ts src/features/reports/screens/ReportDetailScreen.tsx tests/unit/reports/casePdf.test.ts tests/unit/reports/reportDetailExportAndUrdu.test.tsx
git commit -m "feat(reports): add Urdu-capable Case PDF export and detail screen dir=auto support"
```
