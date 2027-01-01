# Sanctuary

Sanctuary is software for animal rescue and care. People can report an animal in distress. Rescue teams and shelters can take those cases. Staff can keep animal records, daily care, money, and donor commitments in one place.

It is a phone-first web app. Staff work against a local database, so records stay usable when the network is down, then sync when the connection returns.

The live site is [sanctuary.themohsinproject.org](https://sanctuary.themohsinproject.org/). You can try a demo at `/playground` without signing in.

## Who it is for

- People who find an animal in distress and want to file a report and follow it
- Rescue teams that log, claim, and work those reports
- Shelters and sanctuaries that keep animal records, run daily care, and track money
- Clinics and caretakers who record treatments and vaccinations
- Supporters who view an organization's public page

Each organization can turn modules on or off: Rescue Reports, Animal Records, Daily Checklist, Financial Ledger, and Donors.

## What it does

**Public site.** Anyone can submit a rescue report with photos and a location at `/report`, in English or Urdu, and track a case at `/report/track/:reportNumber`. An organization can publish a public page at `/{slug}` with the animals and ledger entries it chooses to show. Private notes and donor names stay off that page.

**Rescue reports.** Staff log reports, including walk-in intake, follow a case through its stages, and can claim open public reports. New reports, and reports that stay open, can send push alerts to staff.

**Animal records.** Staff keep a roster with photos, statuses, care notes, treatments, vaccinations, and relationships between animals. Headcount follows the organization's in-care and out-of-care statuses.

**Daily checklist.** Staff tick feeding, cleaning, and wellness tasks for the day. Optional reminders can notify phones.

**Ledger and donors.** Staff record money in and out, attach receipts, and keep donor profiles for monthly commitments. A ledger gift can link to a donor.

**Overview, uploads, and export.** Overview shows a snapshot of the modules the organization uses. Photos and receipts wait in Uploads until they finish sending. Staff can export records from Settings.

**Offline use.** The staff app is installable. Work continues offline. Sync and media upload resume when the device is back online.

## Run it locally

You need Node.js 20 or later, a Supabase project, a PowerSync instance pointed at that database, and a Cloudflare R2 bucket for photos and receipts.

```bash
git clone https://github.com/sohaibbinmohsin/sanctuary.git
cd sanctuary
npm install
cp .env.example .env.local
```

Fill in `.env.local` using the comments in [`.env.example`](./.env.example). Create a user in the Supabase dashboard and put that user's UUID in `SEED_USER_ID`. Then:

```bash
npm run db:setup
npm run dev
```

`db:setup` applies the schema and seeds a test organization. Open `http://localhost:5173`.

For sync to work, deploy [`powersync/sync-streams.yaml`](./powersync/sync-streams.yaml) to your PowerSync instance and set Client Auth to Supabase Auth. For photo and receipt uploads from the browser, allow your local origin on the R2 bucket CORS policy.

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run db:setup` | Apply schema and seed data |
| `npm test -- --run` | Run the test suite |
| `npm run build` | Typecheck and build the production app |
| `npm run db:push` | Push migrations to the development Supabase project |
| `npm run functions:deploy` | Deploy Edge Functions to the development Supabase project |

Local schema and function deploys target the development Supabase project only. Production schema, functions, and PowerSync streams deploy from GitHub Actions on `main`. See [`.github/workflows/`](./.github/workflows/).

## License

Sanctuary is published under a source-available evaluation license. See [LICENSE](./LICENSE).

Built by The Mohsin Project. Contact: [support@themohsinproject.org](mailto:support@themohsinproject.org)
