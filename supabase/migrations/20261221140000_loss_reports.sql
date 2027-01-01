-- Private loss reports, separate from live rescue_reports.
-- Public submit goes through the service-role edge function.
-- Staff who belong to an organization can read submissions.
-- Public tracking returns place and time only, never contact or audio keys.

create sequence if not exists public.loss_report_number_seq start with 101 increment by 1;

create or replace function public.next_loss_report_number()
returns text
language sql
security definer
set search_path = public
as $$
  select 'LOSS-R' || nextval('public.loss_report_number_seq')::text;
$$;

create table if not exists public.loss_reports (
  id uuid primary key default gen_random_uuid(),
  report_number text not null unique,
  city text,
  location_area text,
  location_landmark text,
  latitude double precision,
  longitude double precision,
  place_text text,
  found_at timestamptz,
  place_audio_key text,
  when_audio_key text,
  food_text text,
  food_audio_key text,
  medicine_text text,
  medicine_audio_key text,
  recent_change_text text,
  recent_change_audio_key text,
  other_animals_text text,
  other_animals_audio_key text,
  reporter_name text not null,
  reporter_phone text not null,
  reporter_cnic text not null,
  share_acknowledged boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.loss_report_media (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.loss_reports(id) on delete cascade,
  r2_key text not null,
  kind text not null check (kind in ('photo', 'video')),
  created_at timestamptz not null default now()
);

create index if not exists loss_reports_created_at_idx
  on public.loss_reports (created_at desc);
create index if not exists loss_report_media_report_id_idx
  on public.loss_report_media (report_id, created_at);

alter table public.loss_reports enable row level security;
alter table public.loss_report_media enable row level security;

drop policy if exists loss_reports_staff_select on public.loss_reports;
create policy loss_reports_staff_select on public.loss_reports
  for select
  to authenticated
  using (
    exists (
      select 1 from public.org_members m
      where m.user_id = auth.uid()
    )
  );

drop policy if exists loss_report_media_staff_select on public.loss_report_media;
create policy loss_report_media_staff_select on public.loss_report_media
  for select
  to authenticated
  using (
    exists (
      select 1 from public.org_members m
      where m.user_id = auth.uid()
    )
  );

revoke all on public.loss_reports from anon, authenticated;
revoke all on public.loss_report_media from anon, authenticated;
grant select on public.loss_reports to authenticated;
grant select on public.loss_report_media to authenticated;
grant all on public.loss_reports to service_role;
grant all on public.loss_report_media to service_role;

create or replace function public.get_public_loss_report_by_number(p_report_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trimmed text := trim(coalesce(p_report_number, ''));
  v_report public.loss_reports%rowtype;
begin
  if v_trimmed = '' then
    return null;
  end if;

  select *
  into v_report
  from public.loss_reports r
  where upper(r.report_number) = upper(v_trimmed)
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'report_number', v_report.report_number,
    'created_at', v_report.created_at,
    'city', v_report.city,
    'location_area', v_report.location_area,
    'found_at', v_report.found_at
  );
end;
$$;

grant execute on function public.next_loss_report_number() to service_role;
grant execute on function public.get_public_loss_report_by_number(text) to anon, authenticated;
