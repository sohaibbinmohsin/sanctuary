-- Staff donor profiles: one row is one monthly commitment.
-- Anonymous roles get no policies. Cross-org reads fail closed through user_org_ids().

create table if not exists public.membership_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  label text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_membership_types_org on public.membership_types(org_id);

create table if not exists public.donors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  display_name text not null,
  membership_type_id uuid references public.membership_types(id) on delete set null,
  monthly_amount_cents integer check (monthly_amount_cents is null or monthly_amount_cents > 0),
  currency text check (currency is null or currency in ('PKR', 'USD')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_donors_org on public.donors(org_id);
create index if not exists idx_donors_membership_type on public.donors(membership_type_id);

create table if not exists public.donor_received_months (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  donor_id uuid not null references public.donors(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  created_at timestamptz not null default now(),
  unique (donor_id, month)
);

create index if not exists idx_donor_received_months_org on public.donor_received_months(org_id);
create index if not exists idx_donor_received_months_donor on public.donor_received_months(donor_id);

alter table public.ledger_entries
  add column if not exists donor_id uuid references public.donors(id) on delete set null;

alter table public.ledger_entries
  drop constraint if exists ledger_entries_donor_id_money_in;

alter table public.ledger_entries
  add constraint ledger_entries_donor_id_money_in
  check (donor_id is null or direction = 'in');

create index if not exists idx_ledger_entries_donor on public.ledger_entries(donor_id);

alter table public.membership_types enable row level security;
alter table public.donors enable row level security;
alter table public.donor_received_months enable row level security;

drop policy if exists membership_types_all on public.membership_types;
create policy membership_types_all on public.membership_types for all
  using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

drop policy if exists donors_all on public.donors;
create policy donors_all on public.donors for all
  using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

drop policy if exists donor_received_months_all on public.donor_received_months;
create policy donor_received_months_all on public.donor_received_months for all
  using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

alter publication powersync add table
  public.membership_types,
  public.donors,
  public.donor_received_months;
