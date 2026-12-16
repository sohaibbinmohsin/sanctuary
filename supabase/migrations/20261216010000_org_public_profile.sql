-- Add public profile fields (description, facebook_url, instagram_url, website_url) to organizations
-- and return attending organization details from get_public_report_by_number.

alter table public.organizations
  add column if not exists description text,
  add column if not exists facebook_url text,
  add column if not exists instagram_url text,
  add column if not exists website_url text;

-- Backfill known partner organizations (without overwriting existing values or touching "My Shelter" / "Test Shelter")
update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Pioneering state-backed 24/7 rescue unit handling anti-cruelty enforcement, rapid veterinary dispatch, and emergency trauma triage.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/parcpoliceanimalrescuecentre/'
  )
where lower(trim(name)) = 'police animal rescue center'
   or upper(trim(coalesce(initials, ''))) = 'PARC';

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Animal sanctuary caring for 300+ rescued animals with medical triage, clinical care, and lifetime shelter.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/madeehakhatri/'
  )
where lower(trim(name)) = 'tales of second chances'
   or upper(trim(coalesce(initials, ''))) = 'TOSC';

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Rehabilitation centre in Lahore providing medical care for rescued animals with partner veterinary clinics.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/chiraghgharanimalrehab/'
  )
where lower(trim(name)) = 'chiragh ghar animal rehab'
   or upper(trim(coalesce(initials, ''))) = 'CGAR';

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Collegiate rescue managing TNR programs, injury recovery, active feeding routes, and adoption placements.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/whiskers.fccu/'
  )
where lower(trim(name)) = 'whiskers fccu'
   or upper(trim(coalesce(initials, ''))) in ('FAW', 'FCCU');

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Student-led campus welfare society managing veterinary vaccination drives and emergency foster care.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/aws_lums/'
  )
where lower(trim(name)) in ('animal welfare society at lums', 'animal welfare society lums')
   or upper(trim(coalesce(initials, ''))) like 'AWS%';

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Direct emergency relief, feeding, and medical treatment for animals in severe crisis conditions.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/gazaanimalrescues/'
  )
where lower(trim(name)) in ('gaza animal rescues team', 'gaza animal rescues')
   or upper(trim(coalesce(initials, ''))) like 'GAR%';

update public.organizations
set
  description = coalesce(
    nullif(trim(description), ''),
    'Student-run university welfare club conducting rescue triage and campus health maintenance.'
  ),
  instagram_url = coalesce(
    nullif(trim(instagram_url), ''),
    'https://www.instagram.com/nsac_nust/'
  )
where lower(trim(name)) = 'nust stray animals club'
   or upper(trim(coalesce(initials, ''))) = 'NSAC';

-- Update get_public_report_by_number to include full attending organization details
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
