-- Report Web Push alerts (new + pending 2h/6h) and public resume after rejection.

alter table public.rescue_reports
  add column if not exists reporter_resumed_at timestamptz;

create table if not exists public.report_alert_sends (
  report_id uuid not null references public.rescue_reports(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('new', 'pending_2h', 'pending_6h')),
  sent_at timestamptz not null default now(),
  primary key (report_id, org_id, kind)
);

create index if not exists idx_report_alert_sends_org
  on public.report_alert_sends (org_id, sent_at desc);

alter table public.report_alert_sends enable row level security;

create table if not exists public.report_alert_outbox (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.rescue_reports(id) on delete cascade,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists idx_report_alert_outbox_pending
  on public.report_alert_outbox (created_at)
  where processed_at is null;

alter table public.report_alert_outbox enable row level security;

-- Runtime invoke config written by the production GitHub Action. No client policies.
create table if not exists public.report_alert_runtime (
  id integer primary key default 1 check (id = 1),
  functions_base_url text,
  service_role_key text,
  updated_at timestamptz not null default now()
);

alter table public.report_alert_runtime enable row level security;

create or replace function public.enqueue_report_alert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_runtime public.report_alert_runtime%rowtype;
begin
  if tg_op = 'INSERT' then
    insert into public.report_alert_outbox (report_id) values (new.id);
  elsif tg_op = 'UPDATE'
    and new.org_id is not null
    and (old.org_id is distinct from new.org_id) then
    insert into public.report_alert_outbox (report_id) values (new.id);
  else
    return new;
  end if;

  select * into v_runtime from public.report_alert_runtime where id = 1;
  if v_runtime.functions_base_url is not null and v_runtime.service_role_key is not null then
    perform net.http_post(
      url := rtrim(v_runtime.functions_base_url, '/') || '/report-alerts',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_runtime.service_role_key
      ),
      body := jsonb_build_object('mode', 'dispatch')
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enqueue_report_alert on public.rescue_reports;
create trigger trg_enqueue_report_alert
after insert or update of org_id on public.rescue_reports
for each row
execute function public.enqueue_report_alert();

create or replace function public.get_public_report_by_number(p_report_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trimmed text := trim(coalesce(p_report_number, ''));
  v_report public.rescue_reports%rowtype;
  v_org record;
  v_photos jsonb;
begin
  if v_trimmed = '' then
    return null;
  end if;

  select *
  into v_report
  from public.rescue_reports r
  where r.is_public_trackable = true
    and r.archived = false
    and (
      upper(r.report_number) = upper(v_trimmed)
      or (
        v_trimmed ~ '^[0-9]+$'
        and upper(r.report_number) in ('PUB-R' || v_trimmed, 'SANCTUARY-R' || v_trimmed)
      )
    )
  order by (upper(r.report_number) = upper(v_trimmed)) desc, r.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  if v_report.org_id is not null then
    select
      o.name,
      o.initials,
      o.public_slug,
      o.logo_r2_key,
      o.description,
      o.facebook_url,
      o.instagram_url,
      o.website_url,
      o.service_cities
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
    'org_logo_r2_key', coalesce(v_org.logo_r2_key, null),
    'org_description', coalesce(v_org.description, null),
    'org_facebook_url', coalesce(v_org.facebook_url, null),
    'org_instagram_url', coalesce(v_org.instagram_url, null),
    'org_website_url', coalesce(v_org.website_url, null),
    'org_service_cities', coalesce(to_jsonb(v_org.service_cities), '[]'::jsonb),
    'report_number', v_report.report_number,
    'category', v_report.category,
    'species', v_report.species,
    'life_stage', v_report.life_stage,
    'animal_count', v_report.animal_count,
    'group_breakdown', v_report.group_breakdown,
    'chief_complaint', v_report.chief_complaint,
    'status', v_report.status,
    'transport_type', v_report.transport_type,
    'city', v_report.city,
    'location_area', v_report.location_area,
    'location_landmark', v_report.location_landmark,
    'latitude', v_report.latitude,
    'longitude', v_report.longitude,
    'reporter_name', v_report.reporter_name,
    'reporter_phone', v_report.reporter_phone,
    'reporter_cnic', v_report.reporter_cnic,
    'dismissal_reason', v_report.dismissal_reason,
    'reporter_resumed_at', v_report.reporter_resumed_at,
    'stage_logged_at', v_report.stage_logged_at,
    'stage_accepted_at', v_report.stage_accepted_at,
    'stage_dispatched_at', v_report.stage_dispatched_at,
    'stage_attended_at', v_report.stage_attended_at,
    'created_at', v_report.created_at,
    'photos', v_photos
  );
end;
$$;

create or replace function public.resume_public_report(p_report_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trimmed text := trim(coalesce(p_report_number, ''));
  v_report public.rescue_reports%rowtype;
begin
  if v_trimmed = '' then
    return jsonb_build_object('resumed', false, 'reason', 'missing_number');
  end if;

  update public.rescue_reports
  set status = 'logged',
      reporter_resumed_at = now(),
      updated_at = now()
  where is_public_trackable = true
    and archived = false
    and status = 'cancelled'
    and (
      upper(report_number) = upper(v_trimmed)
      or (
        v_trimmed ~ '^[0-9]+$'
        and upper(report_number) in ('PUB-R' || v_trimmed, 'SANCTUARY-R' || v_trimmed)
      )
    )
  returning * into v_report;

  if not found then
    return jsonb_build_object('resumed', false, 'reason', 'not_resumable');
  end if;

  return jsonb_build_object(
    'resumed', true,
    'status', v_report.status,
    'report_number', v_report.report_number
  );
end;
$$;

grant execute on function public.get_public_report_by_number(text) to anon, authenticated;
grant execute on function public.resume_public_report(text) to anon, authenticated;
