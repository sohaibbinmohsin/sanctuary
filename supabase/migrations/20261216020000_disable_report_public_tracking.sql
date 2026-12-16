create or replace function public.disable_report_public_tracking(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.rescue_reports%rowtype;
begin
  update public.rescue_reports
  set is_public_trackable = false,
      updated_at = now()
  where id = p_report_id
    and org_id is not null
    and org_id in (select public.user_org_ids())
  returning * into v_report;

  if not found then
    raise exception 'Report not found or access denied';
  end if;

  return jsonb_build_object(
    'disabled', true,
    'report_id', v_report.id,
    'report_number', v_report.report_number
  );
end;
$$;

grant execute on function public.disable_report_public_tracking(uuid) to authenticated;
