# Public Report Broadcast & Multi-Org Dispatch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable anonymous public rescue reports on `/report` to broadcast to all `reports`-enabled organizations covering that city, with atomic first-accept wins, per-org decline, opt-in public tracking for internal reports, org `service_cities` configuration (defaulting existing orgs to `Lahore`), onboarding case-acceptance selection, and default city on staff report intake.

**Architecture:** Shared `rescue_reports` table with nullable `org_id`, `is_public_broadcast`, `is_public_trackable`, and a `report_declines` table. Unauthenticated `/report` submissions upload photos via `r2-sign` public mode and submit through a rate-limited `submit-public-report` Edge Function; eligible orgs view open requests via `list_open_public_reports` (with Realtime updates) and atomically claim or decline via `SECURITY DEFINER` Postgres RPCs (`accept_public_report`, `decline_public_report`).

**Tech Stack:** React 19, TypeScript, Vite, PowerSync (`@powersync/web`, `@powersync/react`), Supabase (Postgres migrations, RLS, `SECURITY DEFINER` RPCs, Deno Edge Functions), Cloudflare R2, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-public-report-broadcast-design.md`

## Global Constraints

- Internal staff reports (`/reports/new`) always have `org_id NOT NULL`, `is_public_broadcast = false`, and `is_public_trackable = false` by default.
- `/report` (`PublicReportScreen`) always submits as an anonymous public broadcast regardless of whether the browser has an active staff session.
- Pre-claim open broadcast requests show full case details (including reporter Name, Phone, CNIC) to eligible orgs in that city (`reports` enabled in `enabled_modules` and `lower(trim(city))` in `service_cities`).
- Existing organizations' `service_cities` must be backfilled to `ARRAY['Lahore']`.
- Always commit and push with `Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>`.

## Review Focus

- **Concurrent Accept race:** Two organizations clicking Accept on the same open report at the same time — only the first succeeds; the second receives `{ claimed: false, reason: 'already_claimed' }`, removes the card, and sees a clear notice without crashing.
- **City case & whitespace normalization:** Public report submitted with `" lahore "` or `"Lahore"` matches an org with `service_cities = ['Lahore']`; an org without `'reports'` in `enabled_modules` or without that city never sees it.
- **Private report isolation:** `get_public_report_by_number` returns `null` for internal reports where `is_public_trackable = false`, even if an unauthenticated caller guesses the exact `report_number`.
- **Service cities parsing across Postgres & PowerSync:** `parseServiceCities` handles `null`, `string[]`, JSON `string` (`'["Lahore","Karachi"]'`), and Postgres array literal (`'{Lahore,Karachi}'`).
- **Staff intake default city in edit mode:** Opening `/reports/:id/edit` preserves the existing report's `city` rather than overwriting it with the org's primary `service_cities[0]`.

---

### Task 1: Database Migration, RLS Policies, RPCs & PowerSync Schema

**Files:**
- Create: `supabase/migrations/20261216000000_public_report_broadcast.sql`
- Modify: `powersync/sync-streams.yaml:13-28`
- Modify: `src/features/sync/powersync/schema.ts:3-13,177-215`
- Test: `tests/unit/reports/publicBroadcastMigration.test.ts`

**Interfaces:**
- Produces SQL columns: `organizations.service_cities text[]`, `rescue_reports.is_public_broadcast boolean`, `rescue_reports.is_public_trackable boolean`, table `report_declines`, sequence `public_report_number_seq`.
- Produces RPCs: `list_open_public_reports(p_org_id uuid)`, `accept_public_report(p_report_id uuid, p_org_id uuid)`, `decline_public_report(p_report_id uuid, p_org_id uuid)`, `enable_report_public_tracking(p_report_id uuid)`, `get_public_report_by_number(p_report_number text)`.
- Produces PowerSync columns: `organizations.service_cities`, `rescue_reports.is_public_broadcast`, `rescue_reports.is_public_trackable`.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/reports/publicBroadcastMigration.test.ts` asserting the migration SQL file exists and defines `service_cities`, `ARRAY['Lahore']` backfill, `is_public_broadcast`, `is_public_trackable`, `report_declines`, and all 5 RPC functions, plus PowerSync `schema.ts` includes `service_cities`, `is_public_broadcast`, and `is_public_trackable`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/publicBroadcastMigration.test.ts`
Expected: FAIL (migration file and schema columns do not exist yet).

- [ ] **Step 3: Create `supabase/migrations/20261216000000_public_report_broadcast.sql` and update `powersync/sync-streams.yaml` + `src/features/sync/powersync/schema.ts`**

- Add `service_cities text[] not null default '{}'::text[]` to `public.organizations` and backfill existing rows to `array['Lahore']`.
- Alter `public.rescue_reports` (`org_id` drop `not null`, add `is_public_broadcast boolean not null default false`, `is_public_trackable boolean not null default false`, check `(is_public_broadcast = true or org_id is not null)`, partial index on open broadcasts).
- Alter `public.report_photos` (`org_id` drop `not null`).
- Create `public.report_declines`, enable RLS, add policies for `rescue_reports`, `report_photos`, `report_declines`.
- Create `public.public_report_number_seq` and the 5 `SECURITY DEFINER` RPCs (`list_open_public_reports`, `accept_public_report`, `decline_public_report`, `enable_report_public_tracking`, `get_public_report_by_number`).
- Update `powersync/sync-streams.yaml` and `src/features/sync/powersync/schema.ts` with `service_cities`, `is_public_broadcast`, `is_public_trackable`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/publicBroadcastMigration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261216000000_public_report_broadcast.sql powersync/sync-streams.yaml src/features/sync/powersync/schema.ts tests/unit/reports/publicBroadcastMigration.test.ts
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(db): add multi-city org coverage, broadcast rescue_reports, and claim/decline RPCs"
```

---

### Task 2: Service Cities Domain Helper, `useCurrentMember`, & Settings UI

**Files:**
- Create: `src/shared/domain/serviceCities.ts`
- Create: `src/features/settings/components/ServiceCitiesPicker.tsx`
- Modify: `src/shared/hooks/useCurrentMember.ts:14-62,96-152`
- Modify: `src/features/settings/domain/settings.ts`
- Modify: `src/features/settings/screens/SettingsScreen.tsx`
- Test: `tests/unit/shared/serviceCities.test.ts`

**Interfaces:**
- Consumes: `organizations.service_cities` from Task 1.
- Produces: `parseServiceCities(raw: unknown): string[]`, `serializeServiceCities(cities: string[]): string`, `ServiceCitiesPicker` component, `CurrentMember.serviceCities: string[]`, `updateOrgServiceCities(db, orgId, cities)`.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/shared/serviceCities.test.ts` testing `parseServiceCities` with `null`, `['Lahore', 'Karachi']`, `'["Lahore","Islamabad"]'`, `'{Lahore,"Rawalpindi"}'`, deduplication, and trimming, plus `ServiceCitiesPicker` toggling cities.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/shared/serviceCities.test.ts`
Expected: FAIL (`serviceCities.ts` not found).

- [ ] **Step 3: Implement `serviceCities.ts`, `useCurrentMember.ts`, `settings.ts`, `ServiceCitiesPicker.tsx`, and wire into `SettingsScreen.tsx`**

- Implement `parseServiceCities` and `serializeServiceCities` in `src/shared/domain/serviceCities.ts`.
- Select `o.service_cities as org_service_cities` in `useCurrentMember.ts` and map `serviceCities: parseServiceCities(row.org_service_cities)`.
- Add `updateOrgServiceCities(db, orgId, cities)` in `src/features/settings/domain/settings.ts` (updating both local SQLite and Supabase `organizations.service_cities` array).
- Build `ServiceCitiesPicker` using `getAllSupportedCities()` and render it in `SettingsScreen.tsx`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/shared/serviceCities.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/shared/domain/serviceCities.ts src/features/settings/components/ServiceCitiesPicker.tsx src/shared/hooks/useCurrentMember.ts src/features/settings/domain/settings.ts src/features/settings/screens/SettingsScreen.tsx tests/unit/shared/serviceCities.test.ts
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(settings): add multi-city service_cities support and Settings picker"
```

---

### Task 3: Onboarding Case-Acceptance & Service Cities Selection

**Files:**
- Modify: `src/features/onboarding/domain/onboarding.ts:37-128`
- Modify: `src/features/onboarding/components/StepIdentity.tsx`
- Modify: `src/features/onboarding/screens/OnboardingScreen.tsx:25-150`
- Test: `tests/unit/onboarding/stepComponents.test.tsx`

**Interfaces:**
- Consumes: `ServiceCitiesPicker` and `serializeServiceCities` from Task 2; `ALL_MODULE_IDS` from `src/shared/domain/modules.ts`.
- Produces: `CommitOnboardingInput.acceptsReports?: boolean` and `CommitOnboardingInput.serviceCities?: string[]` persisted to `organizations.enabled_modules` and `organizations.service_cities`.

- [ ] **Step 1: Write the failing test**

Add tests to `tests/unit/onboarding/stepComponents.test.tsx` verifying:
- `StepIdentity` renders "Will your organization accept rescue cases?" (Yes / No), and when Yes is selected, shows `ServiceCitiesPicker`.
- `commitOnboarding` enables `'reports'` in `enabled_modules` and saves `service_cities` when `acceptsReports: true`, and excludes `'reports'` when `acceptsReports: false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/onboarding/stepComponents.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Update `StepIdentity.tsx`, `OnboardingScreen.tsx`, and `onboarding.ts`**

- Add `acceptsReports` (default `true` or explicit Yes/No toggle) and `serviceCities` state to `OnboardingScreen.tsx` and props to `StepIdentity.tsx`.
- Require at least one city in `serviceCities` when `acceptsReports` is `true` before advancing/committing.
- Update `commitOnboarding` in `src/features/onboarding/domain/onboarding.ts` to write `enabled_modules` (including or excluding `'reports'`) and `service_cities`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/onboarding/stepComponents.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/onboarding/domain/onboarding.ts src/features/onboarding/components/StepIdentity.tsx src/features/onboarding/screens/OnboardingScreen.tsx tests/unit/onboarding/stepComponents.test.tsx
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(onboarding): ask if org accepts rescue cases and capture service cities"
```

---

### Task 4: Default City on Staff Report Intake (`ReportIntakeScreen`)

**Files:**
- Modify: `src/features/reports/screens/ReportIntakeScreen.tsx:120-135,280-290`
- Test: `tests/unit/reports/reportIntakeScreen.test.tsx`

**Interfaces:**
- Consumes: `member.serviceCities` from Task 2.
- Produces: Default `city` initialized to `member?.serviceCities?.[0] || 'Lahore'` on new reports (preserving `report.city` in edit mode).

- [ ] **Step 1: Write the failing test**

Add tests in `tests/unit/reports/reportIntakeScreen.test.tsx` verifying:
- When `member.serviceCities` is `['Karachi', 'Hyderabad']`, `/reports/new` defaults `City` to `'Karachi'`.
- In `/reports/:id/edit`, the existing report's `city` (e.g. `'Islamabad'`) is preserved and not overwritten by `member.serviceCities[0]`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/reportIntakeScreen.test.tsx`
Expected: FAIL (defaults to `'Lahore'`).

- [ ] **Step 3: Update `ReportIntakeScreen.tsx`**

Initialize `city` from `member?.serviceCities?.[0] || 'Lahore'` and sync when `member?.serviceCities` loads if `!isEditMode` and the user hasn't edited `city`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/reportIntakeScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/screens/ReportIntakeScreen.tsx tests/unit/reports/reportIntakeScreen.test.tsx
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(reports): default staff intake city to organization primary service city"
```

---

### Task 5: Public Submission & R2 Photo Upload Edge Functions

**Files:**
- Modify: `supabase/functions/r2-sign/index.ts`
- Create: `supabase/functions/submit-public-report/index.ts`
- Test: `tests/unit/reports/submitPublicReportValidation.test.ts`

**Interfaces:**
- Consumes: `rescue_reports`, `report_photos`, `public_report_number_seq` from Task 1.
- Produces: `POST /functions/v1/r2-sign` public mode (`action: 'public-upload'`, `key: 'public/reports/...'`), `POST /functions/v1/submit-public-report` returning `{ id: string, reportNumber: string }`.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/reports/submitPublicReportValidation.test.ts` testing payload validation and sanitization helpers (honeypot rejection, required Phone/Name/CNIC/City/Location, normalizing city).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/submitPublicReportValidation.test.ts`
Expected: FAIL.

- [ ] **Step 3: Update `r2-sign/index.ts` and implement `submit-public-report/index.ts`**

- In `r2-sign/index.ts`: support unauthenticated `action: 'public-upload'` strictly scoped to `public/reports/<uuid>/<uuid>.jpg` with IP rate limiting (`_shared/rateLimit.ts`).
- In `submit-public-report/index.ts`: validate inputs, reject honeypot, generate `PUB-R<nextval('public_report_number_seq')>`, insert into `rescue_reports` (`org_id = null`, `is_public_broadcast = true`, `is_public_trackable = true`, `intake_source = 'citizen'`, `status = 'logged'`) and `report_photos`, and return `{ id, reportNumber }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/submitPublicReportValidation.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/r2-sign/index.ts supabase/functions/submit-public-report/index.ts tests/unit/reports/submitPublicReportValidation.test.ts
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(edge): add public report submission and public R2 photo upload endpoints"
```

---

### Task 6: Public Form & Public Case Tracker Client Integration

**Files:**
- Modify: `src/features/reports/screens/PublicReportScreen.tsx:30-345`
- Modify: `src/features/reports/screens/PublicReportTrackScreen.tsx:140-315`
- Test: `tests/unit/reports/publicReportScreen.test.tsx`, `tests/unit/reports/publicReportTrackScreen.test.tsx`

**Interfaces:**
- Consumes: `r2-sign` (`public-upload`), `submit-public-report` (Task 5), `get_public_report_by_number` RPC (Task 1).
- Produces: End-to-end anonymous submission from `PublicReportScreen` and live remote tracking in `PublicReportTrackScreen`.

- [ ] **Step 1: Write the failing tests**

Update `tests/unit/reports/publicReportScreen.test.tsx` and `tests/unit/reports/publicReportTrackScreen.test.tsx` to assert:
- `PublicReportScreen` calls `submit-public-report` (even when `useCurrentMember()` returns a signed-in member) and navigates to `/report/track/<reportNumber>`.
- `PublicReportTrackScreen` calls `supabase.rpc('get_public_report_by_number', ...)` when not found in local DB/cache and renders the returned case + claiming org name.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/unit/reports/publicReportScreen.test.tsx tests/unit/reports/publicReportTrackScreen.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Update `PublicReportScreen.tsx` and `PublicReportTrackScreen.tsx`**

- Remove `useCurrentMember()` / local `createRescueReport()` branch from `PublicReportScreen.tsx`; compress & upload photos via `r2-sign` (`public-upload`) and POST to `submit-public-report` (with graceful local fallback in tests/offline if `VITE_SUPABASE_URL` is unset).
- In `PublicReportTrackScreen.tsx`, query `supabase.rpc('get_public_report_by_number', { p_report_number })` when not found locally.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/unit/reports/publicReportScreen.test.tsx tests/unit/reports/publicReportTrackScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/screens/PublicReportScreen.tsx src/features/reports/screens/PublicReportTrackScreen.tsx tests/unit/reports/publicReportScreen.test.tsx tests/unit/reports/publicReportTrackScreen.test.tsx
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(reports): wire public report form and tracker to backend broadcast endpoints"
```

---

### Task 7: Open Broadcast Requests Queue & Accept/Decline in `ReportsListScreen`

**Files:**
- Create: `src/features/reports/domain/publicBroadcast.ts`
- Create: `src/features/reports/components/OpenRequestsSection.tsx`
- Modify: `src/features/reports/screens/ReportsListScreen.tsx`
- Test: `tests/unit/reports/openRequestsSection.test.tsx`

**Interfaces:**
- Consumes: `list_open_public_reports`, `accept_public_report`, `decline_public_report` RPCs (Task 1), `member.orgId`, `member.serviceCities` (Task 2).
- Produces: `listOpenPublicReports(orgId)`, `acceptPublicReport(reportId, orgId)`, `declinePublicReport(reportId, orgId)`, and `OpenRequestsSection` UI in `ReportsListScreen`.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/reports/openRequestsSection.test.tsx` verifying:
- Renders open broadcast requests with species, complaint, city/area, reporter Name/Phone/CNIC, and Accept / Decline buttons.
- Clicking **Accept** calls `acceptPublicReport(reportId, orgId)` and invokes `onAccepted(report)`.
- When `acceptPublicReport` returns `{ claimed: false, reason: 'already_claimed' }`, removes the card and displays `"Already accepted by another organization"`.
- Clicking **Decline** calls `declinePublicReport(reportId, orgId)` and removes the card locally.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/openRequestsSection.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `publicBroadcast.ts`, `OpenRequestsSection.tsx`, and wire into `ReportsListScreen.tsx`**

- Implement RPC wrappers + Supabase Realtime subscription (`postgres_changes` on `rescue_reports` where `org_id is null`) in `src/features/reports/domain/publicBroadcast.ts`.
- Render `OpenRequestsSection` at the top of `ReportsListScreen.tsx` when the org has `serviceCities.length > 0` (and show a brief prompt to set service cities in Settings if `serviceCities.length === 0`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/openRequestsSection.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/domain/publicBroadcast.ts src/features/reports/components/OpenRequestsSection.tsx src/features/reports/screens/ReportsListScreen.tsx tests/unit/reports/openRequestsSection.test.tsx
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(reports): add Open Requests broadcast queue with atomic Accept and Decline"
```

---

### Task 8: Opt-in Public Tracking Share Flow on `ReportDetailScreen`

**Files:**
- Modify: `src/features/reports/screens/ReportDetailScreen.tsx`
- Test: `tests/unit/reports/reportDetailScreen.test.tsx`

**Interfaces:**
- Consumes: `enable_report_public_tracking(p_report_id uuid)` RPC (Task 1).
- Produces: **Share tracking link** button + confirmation warning card/modal on `ReportDetailScreen` that sets `is_public_trackable = true` only upon confirmation.

- [ ] **Step 1: Write the failing test**

Add a test in `tests/unit/reports/reportDetailScreen.test.tsx` verifying:
- Clicking **Share tracking link** opens a confirmation warning dialog stating that the case summary will become publicly viewable.
- Canceling does NOT call `enable_report_public_tracking`.
- Confirming calls `supabase.rpc('enable_report_public_tracking', { p_report_id })` and displays/copies the `/report/track/<reportNumber>` link.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/reports/reportDetailScreen.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add Share tracking link + confirmation modal to `ReportDetailScreen.tsx`**

- Add **Share tracking link** action button in `ReportDetailScreen.tsx` (for reports where `is_public_trackable` is false, or direct copy if already shared).
- Show confirmation modal explaining that status, location, photos, and masked reporter details will be publicly viewable at the tracking URL; on confirm, call `enable_report_public_tracking` and copy/display the link.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/unit/reports/reportDetailScreen.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit & Final Verification**

```bash
git add src/features/reports/screens/ReportDetailScreen.tsx tests/unit/reports/reportDetailScreen.test.tsx
git commit --author="Sohaib Bin Mohsin <62615453+sohaibbinmohsin@users.noreply.github.com>" -m "feat(reports): add opt-in public tracking share confirmation on ReportDetailScreen"
```
Run full `npm test` and `npm run build` before opening the PR.
