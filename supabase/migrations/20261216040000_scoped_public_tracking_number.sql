-- Prevent cross-organization tracking number collisions (e.g. TS-R104 vs PUB-R104).
-- Prefixed report numbers now match ONLY that exact report_number (case-insensitive).
-- Bare numeric legacy URLs (e.g. '104') only match public/demo prefixes (PUB-R104, SANCTUARY-R104),
-- never private organization report numbers like TS-R104.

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
    'stage_logged_at', v_report.stage_logged_at,
    'stage_accepted_at', v_report.stage_accepted_at,
    'stage_dispatched_at', v_report.stage_dispatched_at,
    'stage_attended_at', v_report.stage_attended_at,
    'created_at', v_report.created_at,
    'photos', v_photos
  );
end;
$$;
