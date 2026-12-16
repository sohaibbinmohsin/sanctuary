# Public Report Broadcast & Multi-Org Dispatch Design

**Date:** 2026-12-16
**Status:** Ready for Approval
**Branch:** `feat/public-report-broadcast`

## 1. Intent & Why

Currently, unauthenticated public visitors submitting a rescue report on `/report` (`PublicReportScreen`) do not persist reports to any shelter's backend—submissions only write to local browser storage (`sanctuary_public_reports_v1`). Meanwhile, staff-logged reports on `/reports/new` are strictly private to a single `org_id`.

The goal is a **ride-app style request broadcast** for anonymous public reports, plus controlled sharing for internal reports and onboarding support:
- Public submissions on `/report` broadcast to **all organizations operating in that city** that have the **Reports** module enabled.
- Eligible organizations can view full case details (including reporter Name, Phone, and CNIC) to evaluate the request.
- The **first organization to accept** claims the report atomically; it immediately disappears from all other organizations' request queues and enters the claiming organization's standard rescue pipeline.
- **Declining** a report hides it only for the declining organization, leaving it available to all other eligible organizations in that city.
- **Internal staff reports** (`/reports/new`) remain private by default, with an explicit **Share tracking link** confirmation flow if staff choose to make a case publicly trackable.
- **Default city & onboarding:** Staff report intake defaults `City` to the organization's primary service city, existing organizations default to `['Lahore']`, and onboarding asks new partner organizations whether they accept rescue cases (enabling `reports` + letting them choose their `service_cities`).

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. **Multi-city organization coverage:** Organizations configure `service_cities text[]` (multi-city). Existing organizations are backfilled to `ARRAY['Lahore']`.
2. **Onboarding integration:** Onboarding asks new partners if they will accept rescue cases; if yes, it enables the `reports` module and lets them select their `service_cities`.
3. **Default city on staff intake:** `ReportIntakeScreen` (`/reports/new`) defaults `City` to the organization's primary (first) `service_cities` entry.
4. **Real anonymous public submission:** `/report` always submits as a public broadcast (regardless of whether the browser happens to have a signed-in session) via a public Edge Function + public R2 upload.
5. **City + module-based broadcast:** Open public reports (`org_id IS NULL`, `is_public_broadcast = true`) are visible to any organization where `'reports'` is in `enabled_modules` and `lower(trim(report.city))` matches any entry in `service_cities`, excluding organizations in `report_declines`.
6. **Atomic first-accept wins:** Concurrent accepts are serialized in Postgres so only one organization can claim a report; any second organization attempting to accept receives an "Already claimed" response.
7. **Opt-in public tracking for internal reports:** Public broadcasts are trackable at `/report/track/...` by default (`is_public_trackable = true`). Internal staff reports have `is_public_trackable = false` by default and are never returned by the public tracker unless staff explicitly confirm sharing via a warning card on `ReportDetailScreen`.

### Non-Goals
- Re-broadcasting or transferring a report *after* an organization has accepted it (handled by existing partner transfer flows).
- Video upload/playback on public reports.
- Push notifications / SMS alerts for new broadcast requests (can be layered later on top of the same `rescue_reports` insert).

### Anti-Goals
- Exposing private internal reports (`is_public_trackable = false`) on `/report/track/...` or to other organizations.
- Allowing an organization with `reports` disabled, or not operating in the report's city, to view or claim a broadcast report.
- Duplicating report/photo tables into a separate pre-claim schema that drifts from `rescue_reports`.

## 3. Constraints
- **Multi-tenant RLS & PowerSync:** `rescue_reports` and `report_photos` currently enforce `org_id in (select public.user_org_ids())` and PowerSync `sync-streams.yaml` syncs `WHERE org_id IN user_orgs`.
- **Offline-first client:** Staff UI reads/writes local PowerSync SQLite (`useDb()`), while open broadcast requests must reflect real-time server state and claiming must be server-authoritative.
- **Spam & abuse protection:** Anonymous public submission and R2 upload must enforce rate limiting, honeypot, and minimum submission duration checks.

## 4. Approaches Considered

### Approach A: Shared `rescue_reports` with nullable `org_id` + `report_declines` (Chosen)
- Public submissions insert into `rescue_reports` with `org_id = NULL`, `is_public_broadcast = true`, `is_public_trackable = true`, and `status = 'logged'`.
- Internal staff reports insert with `org_id NOT NULL`, `is_public_broadcast = false`, and `is_public_trackable = false` (until explicitly shared).
- A `CHECK` constraint enforces `(is_public_broadcast = true) OR (org_id IS NOT NULL)`.
- `report_declines (report_id, org_id, declined_by, created_at)` records per-org declines.
- **Why chosen:** Zero schema duplication. Once accepted (`UPDATE rescue_reports SET org_id = $org_id ... WHERE id = $id AND org_id IS NULL`), the report and its `report_photos` immediately become standard rows in the claiming org's PowerSync stream, and `PublicReportTrackScreen` queries one table before and after acceptance.

### Approach B: Separate `public_report_requests` table copied on Accept
- Keeps `rescue_reports.org_id NOT NULL`, inserting public reports into `public_report_requests` and copying rows/photos on Accept.
- **Why rejected:** Duplicates report/photo schemas and splits `PublicReportTrackScreen` across two tables before vs. after acceptance.

## 5. Architecture & Detailed Design

### 5.1 Database Schema & Migrations (`supabase/migrations/`)
1. **`organizations`:**
   - Add `service_cities text[] not null default '{}'::text[]`.
   - Backfill existing organizations: `update public.organizations set service_cities = array['Lahore'] where coalesce(array_length(service_cities, 1), 0) = 0;`.
   - Sync `service_cities` to PowerSync (`powersync/sync-streams.yaml` and `src/features/sync/powersync/schema.ts`).
2. **`rescue_reports` & `report_photos`:**
   - Alter `rescue_reports.org_id` to drop `NOT NULL`.
   - Add `is_public_broadcast boolean not null default false`.
   - Add `is_public_trackable boolean not null default false`.
   - Add `CHECK (is_public_broadcast = true OR org_id IS NOT NULL)`.
   - Alter `report_photos.org_id` to drop `NOT NULL` so public report photos can be linked before an org claims the report.
   - Add partial index `idx_rescue_reports_open_broadcast on public.rescue_reports(lower(city), created_at desc) where is_public_broadcast = true and org_id is null and archived = 0`.
3. **`report_declines`:**
   - `id uuid primary key default gen_random_uuid()`
   - `report_id uuid not null references public.rescue_reports(id) on delete cascade`
   - `org_id uuid not null references public.organizations(id) on delete cascade`
   - `declined_by uuid references auth.users(id) on delete set null`
   - `created_at timestamptz not null default now()`
   - `unique (report_id, org_id)`
4. **RLS Policies:**
   - `rescue_reports`: keep `org_id in (select public.user_org_ids())` for owned reports; additionally allow `SELECT` on open broadcast rows (`is_public_broadcast = true and org_id is null and archived = 0`) for users belonging to an org with `'reports'` enabled, `lower(trim(city))` in `service_cities`, and no matching row in `report_declines`. Direct client `UPDATE` on `org_id IS NULL` rows is disallowed; claiming/declining goes through `SECURITY DEFINER` RPCs.
   - `report_photos`: allow `SELECT` when the parent `rescue_reports` row is visible to the user (owned by `user_org_ids()` or an eligible open broadcast).
   - `report_declines`: `org_id in (select public.user_org_ids())`.

### 5.2 Server-Authoritative Postgres RPCs
1. **`list_open_public_reports(p_org_id uuid)`** (`SECURITY DEFINER`):
   - Verifies `auth.uid()` is a member of `p_org_id` and `p_org_id` has `'reports'` enabled in `enabled_modules`.
   - Returns open broadcast `rescue_reports` (`org_id IS NULL`, `is_public_broadcast = true`, `archived = 0`) whose `lower(trim(city))` matches `organizations.service_cities` and has no row in `report_declines` for `(report_id, p_org_id)`, including full reporter details (Name, Phone, CNIC) and photo URLs/keys.
2. **`accept_public_report(p_report_id uuid, p_org_id uuid)`** (`SECURITY DEFINER`):
   - Verifies `auth.uid()` is a member of `p_org_id` and `p_org_id` has `'reports'` enabled.
   - Atomically executes:
     ```sql
     update public.rescue_reports
     set org_id = p_org_id,
         status = 'accepted',
         stage_accepted_at = coalesce(stage_accepted_at, now()),
         updated_at = now()
     where id = p_report_id
       and is_public_broadcast = true
       and org_id is null
       and archived = 0
     returning *;
     ```
   - Updates `report_photos.org_id = p_org_id` for `report_id = p_report_id`.
   - If 0 rows updated, returns `{ claimed: false, reason: 'already_claimed' }`.
3. **`decline_public_report(p_report_id uuid, p_org_id uuid)`** (`SECURITY DEFINER`):
   - Verifies `auth.uid()` is a member of `p_org_id`.
   - Inserts `(p_report_id, p_org_id, auth.uid())` into `report_declines` (`on conflict do nothing`).
4. **`enable_report_public_tracking(p_report_id uuid)`** (`SECURITY DEFINER`):
   - Verifies `auth.uid()` is a member of the report's `org_id` and sets `is_public_trackable = true` on that report.
5. **`get_public_report_by_number(p_report_number text)`** (`SECURITY DEFINER`, granted to `anon, authenticated`):
   - Queries `rescue_reports` **only where `is_public_trackable = true` and `archived = 0`** (matching `report_number` or `id` if UUID-linked).
   - Returns sanitized public tracking data (status, timestamps, species, complaint, city/area/landmark, masked phone/CNIC, photos, and claiming org's public name/initials if `org_id IS NOT NULL`).

### 5.3 Public Submission Edge Functions (`supabase/functions/`)
1. **`submit-public-report`:**
   - Unauthenticated `POST` endpoint using service role + IP rate limiting (`_shared/rateLimit.ts`), honeypot rejection, and input validation (Phone, Name, 13-digit CNIC, City, Area/Location, Category, Species).
   - Generates a globally unique public `report_number` (e.g., `PUB-R<seq>` backed by a Postgres sequence) and inserts into `rescue_reports` (`org_id = NULL`, `is_public_broadcast = true`, `is_public_trackable = true`, `intake_source = 'citizen'`, `status = 'logged'`) and `report_photos` (`org_id = NULL`, `r2_key = ...`, `upload_state = 'uploaded'`).
   - Returns `{ id, reportNumber }`.
2. **Public R2 photo upload (`r2-sign`):**
   - Extend `r2-sign` with a rate-limited public report upload mode for `public/reports/<draftId>/<photoId>.jpg` so unauthenticated reporters can upload compressed JPEGs to R2 before calling `submit-public-report`.

### 5.4 Client UI & State
1. **Onboarding Form (`OnboardingScreen`):**
   - Add a step/question asking new partners: **"Will your organization accept rescue cases / reports?"** (Yes / No).
   - If **Yes**: automatically enable `'reports'` in `enabled_modules` and display a multi-city selector (`service_cities`, using `pak-geodata` cities) so the partner chooses the cities they cover.
   - If **No**: keep `'reports'` disabled and `service_cities` empty.
2. **Organization Settings (`SettingsScreen` / `OrganizationModulesCard`):**
   - Add a **Service Cities** multi-city selector saved to `organizations.service_cities` (visible/editable whenever `reports` is enabled or in Org Settings).
3. **Staff Log Report Form (`ReportIntakeScreen`):**
   - Default `city` on new reports to `member?.serviceCities?.[0] || 'Lahore'`.
4. **Reports Inbox (`ReportsListScreen`):**
   - Add an **"Open Requests"** section/banner fetching open broadcast requests for the org via `list_open_public_reports` (refreshed on focus and via Supabase Realtime `postgres_changes` on `rescue_reports` where `org_id is null`).
   - Each open request card shows species, complaint, city/area, reporter details (Name, Phone, CNIC), photo thumbnail/count, time ago, and **Accept** / **Decline** buttons.
   - **Accept** calls `accept_public_report`: on success, navigates to `/reports/:id` (or refreshes into the org's list); if already claimed, removes the card and displays an "Already accepted by another organization" notice.
   - **Decline** calls `decline_public_report` and removes the card for this org.
5. **Opt-in Public Sharing on Internal Reports (`ReportDetailScreen`):**
   - Add a **"Share tracking link"** button on internal reports. Clicking it opens a confirmation card/modal warning that sharing makes the case summary (status, location, photos, and masked reporter info) publicly viewable via the tracking link. On confirmation, calls `enable_report_public_tracking` (and updates local DB) and copies/displays the `/report/track/<reportNumber>` link.
6. **Public Report Form & Tracker (`PublicReportScreen`, `PublicReportTrackScreen`):**
   - `PublicReportScreen` always submits as a public broadcast via R2 + `submit-public-report` (removing the `useCurrentMember()` local-org branch), caching `{ id, reportNumber }` in `localStorage` as fallback and navigating to `/report/track/<reportNumber>`.
   - `PublicReportTrackScreen` queries `get_public_report_by_number` when not found locally, displaying live status and claiming organization info.

## 6. Calls Made During Design
- **Unclaimed broadcast TTL:** Unclaimed public broadcasts remain open indefinitely until an organization accepts them or all eligible organizations decline.
- **`/report` behavior when signed in:** `/report` always submits as a public broadcast regardless of auth state; staff log private internal reports at `/reports/new`.
- **Internal report sharing:** Uses `is_public_trackable` (default `false`), toggled to `true` only after explicit confirmation on `ReportDetailScreen`.

## 7. Left to the Builder
- Exact PowerSync representation of `service_cities` (JSON `text` vs `text[]` column) in `powersync/sync-streams.yaml` and `schema.ts`.
- Exact UI styling of the "Open Requests" cards in `ReportsListScreen`, the multi-city picker in `SettingsScreen` / `OnboardingScreen`, and the share confirmation modal in `ReportDetailScreen`.
- Full unit tests for RPC wrappers, onboarding flow, `PublicReportScreen` submission, `ReportsListScreen` Accept/Decline, `ReportDetailScreen` share confirmation, and `ReportIntakeScreen` default city.
