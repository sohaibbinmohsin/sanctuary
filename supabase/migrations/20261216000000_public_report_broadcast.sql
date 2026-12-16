-- Public report broadcast, multi-city organization coverage, and opt-in tracking

-- 1. Add multi-city service_cities to organizations and backfill existing orgs to Lahore
alter table public.organizations
  add column if not exists service_cities text[] not null default '{}'::text[];

update public.organizations
set service_cities = array['Lahore']
where coalesce(array_length(service_cities, 1), 0) = 0;

-- 2. Extend rescue_reports & report_photos for public broadcasts and opt-in tracking
alter table public.rescue_reports
  alter column org_id drop not null,
  add column if not exists is_public_broadcast boolean not null default false,
  add column if not exists is_public_trackable boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'rescue_reports_org_or_broadcast_check'
  ) then
    alter table public.rescue_reports
      add constraint rescue_reports_org_or_broadcast_check
      check (is_public_broadcast = true or org_id is not null);
  end if;
end $$;

create index if not exists idx_rescue_reports_open_broadcast
  on public.rescue_reports (lower(trim(city)), created_at desc)
  where is_public_broadcast = true and org_id is null and archived = false;

alter table public.report_photos
  alter column org_id drop not null;

-- 3. Per-org decline tracking for open broadcast reports
create table if not exists public.report_declines (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.rescue_reports(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  declined_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (report_id, org_id)
);

create index if not exists idx_report_declines_org on public.report_declines(org_id);
create index if not exists idx_report_declines_report on public.report_declines(report_id);

alter table public.report_declines enable row level security;

drop policy if exists report_declines_org on public.report_declines;
create policy report_declines_org on public.report_declines for all
  using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

-- Helper: check if an org has 'reports' enabled and covers a given city
create or replace function public.org_accepts_public_city(p_org_id uuid, p_city text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organizations o
    where o.id = p_org_id
      and o.enabled_modules is not null
      and o.enabled_modules like '%"reports"%'
      and exists (
        select 1
        from unnest(o.service_cities) as sc
        where lower(trim(sc)) = lower(trim(coalesce(p_city, '')))
      )
  );
$$;

-- 4. Update RLS policies on rescue_reports and report_photos
drop policy if exists rescue_reports_all on public.rescue_reports;
drop policy if exists rescue_reports_org_all on public.rescue_reports;
drop policy if exists rescue_reports_open_broadcast_select on public.rescue_reports;

create policy rescue_reports_org_all on public.rescue_reports for all
  using (org_id is not null and org_id in (select public.user_org_ids()))
  with check (org_id is not null and org_id in (select public.user_org_ids()));

create policy rescue_reports_open_broadcast_select on public.rescue_reports for select
  using (
    is_public_broadcast = true
    and org_id is null
    and archived = false
    and exists (
      select 1
      from public.org_members m
      where m.user_id = auth.uid()
        and public.org_accepts_public_city(m.org_id, rescue_reports.city)
        and not exists (
          select 1
          from public.report_declines d
          where d.report_id = rescue_reports.id
            and d.org_id = m.org_id
        )
    )
  );

drop policy if exists report_photos_all on public.report_photos;
drop policy if exists report_photos_org_all on public.report_photos;
drop policy if exists report_photos_open_broadcast_select on public.report_photos;

create policy report_photos_org_all on public.report_photos for all
  using (org_id is not null and org_id in (select public.user_org_ids()))
  with check (org_id is not null and org_id in (select public.user_org_ids()));

create policy report_photos_open_broadcast_select on public.report_photos for select
  using (
    exists (
      select 1
      from public.rescue_reports r
      where r.id = report_photos.report_id
        and (
          (r.org_id is not null and r.org_id in (select public.user_org_ids()))
          or (
            r.is_public_broadcast = true
            and r.org_id is null
            and r.archived = false
            and exists (
              select 1
              from public.org_members m
              where m.user_id = auth.uid()
                and public.org_accepts_public_city(m.org_id, r.city)
                and not exists (
                  select 1
                  from public.report_declines d
                  where d.report_id = r.id
                    and d.org_id = m.org_id
                )
            )
          )
        )
    )
  );

-- 5. Sequence & generator RPC for globally unique public broadcast report numbers
create sequence if not exists public.public_report_number_seq start with 101 increment by 1;

create or replace function public.next_public_report_number()
returns text
language sql
security definer
set search_path = public
as $$
  select 'PUB-R' || nextval('public.public_report_number_seq')::text;
$$;

-- 6. Server-authoritative RPCs for open broadcast listing, atomic claim, decline, and tracking
create or replace function public.list_open_public_reports(p_org_id uuid)
returns table (
  id uuid,
  report_number text,
  category text,
  species text,
  chief_complaint text,
  status text,
  location_area text,
  location_landmark text,
  city text,
  latitude double precision,
  longitude double precision,
  life_stage text,
  reporter_name text,
  reporter_phone text,
  reporter_cnic text,
  animal_count integer,
  group_breakdown text,
  stage_logged_at timestamptz,
  created_at timestamptz,
  photos jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.org_members m
    where m.org_id = p_org_id and m.user_id = auth.uid()
  ) then
    raise exception 'Not a member of this organization';
  end if;

  if not exists (
    select 1 from public.organizations o
    where o.id = p_org_id
      and o.enabled_modules is not null
      and o.enabled_modules like '%"reports"%'
  ) then
    return;
  end if;

  return query
  select
    r.id,
    r.report_number,
    r.category,
    r.species,
    r.chief_complaint,
    r.status,
    r.location_area,
    r.location_landmark,
    r.city,
    r.latitude,
    r.longitude,
    r.life_stage,
    r.reporter_name,
    r.reporter_phone,
    r.reporter_cnic,
    r.animal_count,
    r.group_breakdown,
    r.stage_logged_at,
    r.created_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('id', rp.id, 'r2_key', rp.r2_key, 'created_at', rp.created_at)
          order by rp.created_at asc
        )
        from public.report_photos rp
        where rp.report_id = r.id
      ),
      '[]'::jsonb
    ) as photos
  from public.rescue_reports r
  where r.is_public_broadcast = true
    and r.org_id is null
    and r.archived = false
    and public.org_accepts_public_city(p_org_id, r.city)
    and not exists (
      select 1
      from public.report_declines d
      where d.report_id = r.id
        and d.org_id = p_org_id
    )
  order by r.created_at desc;
end;
$$;

create or replace function public.accept_public_report(p_report_id uuid, p_org_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.rescue_reports%rowtype;
begin
  if not exists (
    select 1 from public.org_members m
    where m.org_id = p_org_id and m.user_id = auth.uid()
  ) then
    raise exception 'Not a member of this organization';
  end if;

  if not exists (
    select 1 from public.organizations o
    where o.id = p_org_id
      and o.enabled_modules is not null
      and o.enabled_modules like '%"reports"%'
  ) then
    raise exception 'Reports module is not enabled for this organization';
  end if;

  update public.rescue_reports
  set org_id = p_org_id,
      status = 'accepted',
      stage_accepted_at = coalesce(stage_accepted_at, now()),
      updated_at = now()
  where id = p_report_id
    and is_public_broadcast = true
    and org_id is null
    and archived = false
    and public.org_accepts_public_city(p_org_id, city)
  returning * into v_report;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'already_claimed');
  end if;

  update public.report_photos
  set org_id = p_org_id
  where report_id = p_report_id
    and org_id is null;

  return jsonb_build_object(
    'claimed', true,
    'report_id', v_report.id,
    'report_number', v_report.report_number
  );
end;
$$;

create or replace function public.decline_public_report(p_report_id uuid, p_org_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.org_members m
    where m.org_id = p_org_id and m.user_id = auth.uid()
  ) then
    raise exception 'Not a member of this organization';
  end if;

  insert into public.report_declines (report_id, org_id, declined_by)
  values (p_report_id, p_org_id, auth.uid())
  on conflict (report_id, org_id) do nothing;

  return jsonb_build_object('declined', true);
end;
$$;

create or replace function public.enable_report_public_tracking(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.rescue_reports%rowtype;
begin
  update public.rescue_reports
  set is_public_trackable = true,
      updated_at = now()
  where id = p_report_id
    and org_id is not null
    and org_id in (select public.user_org_ids())
  returning * into v_report;

  if not found then
    raise exception 'Report not found or access denied';
  end if;

  return jsonb_build_object(
    'enabled', true,
    'report_id', v_report.id,
    'report_number', v_report.report_number
  );
end;
$$;

create or replace function public.get_public_report_by_number(p_report_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_digits text := regexp_replace(coalesce(p_report_number, ''), '\D+', '', 'g');
  v_report public.rescue_reports%rowtype;
  v_org record;
  v_photos jsonb;
begin
  if v_digits = '' and trim(coalesce(p_report_number, '')) = '' then
    return null;
  end if;

  select *
  into v_report
  from public.rescue_reports r
  where r.is_public_trackable = true
    and r.archived = false
    and (
      upper(r.report_number) = upper(trim(p_report_number))
      or (v_digits <> '' and regexp_replace(r.report_number, '\D+', '', 'g') = v_digits)
    )
  order by (upper(r.report_number) = upper(trim(p_report_number))) desc, r.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  if v_report.org_id is not null then
    select o.name, o.initials, o.public_slug
    into v_org
    from public.organizations o
    where o.id = v_report.org_id;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', rp.id, 'r2_key', rp.r2_key, 'created_at', rp.created_at)
      order by rp.created_at asc
    ),
    '[]'::jsonb
  )
  into v_photos
  from public.report_photos rp
  where rp.report_id = v_report.id;

  return jsonb_build_object(
    'id', v_report.id,
    'org_id', v_report.org_id,
    'org_name', coalesce(v_org.name, null),
    'org_initials', coalesce(v_org.initials, null),
    'org_public_slug', coalesce(v_org.public_slug, null),
    'report_number', v_report.report_number,
    'category', v_report.category,
    'species', v_report.species,
    'life_stage', v_report.life_stage,
    'animal_count', v_report.animal_count,
    'group_breakdown', v_report.group_breakdown,
    'chief_complaint', v_report.chief_complaint,
    'status', v_report.status,
    'city', v_report.city,
    'location_area', v_report.location_area,
    'location_landmark', v_report.location_landmark,
    'latitude', v_report.latitude,
    'longitude', v_report.longitude,
    'reporter_name', v_report.reporter_name,
    'reporter_phone', v_report.reporter_phone,
    'reporter_cnic', v_report.reporter_cnic,
    'stage_logged_at', v_report.stage_logged_at,
    'stage_accepted_at', v_report.stage_accepted_at,
    'stage_dispatched_at', v_report.stage_dispatched_at,
    'stage_attended_at', v_report.stage_attended_at,
    'created_at', v_report.created_at,
    'photos', v_photos
  );
end;
$$;

grant execute on function public.next_public_report_number() to service_role;
grant execute on function public.list_open_public_reports(uuid) to authenticated;
grant execute on function public.accept_public_report(uuid, uuid) to authenticated;
grant execute on function public.decline_public_report(uuid, uuid) to authenticated;
grant execute on function public.enable_report_public_tracking(uuid) to authenticated;
grant execute on function public.get_public_report_by_number(text) to anon, authenticated;
