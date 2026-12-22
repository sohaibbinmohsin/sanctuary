-- Loss reports are readable only by the designated Sanctuary account.
-- Other signed-in staff cannot read rows through RLS or the public lookup RPC.

create or replace function public.can_read_loss_reports()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'sohaibbinmohsin@gmail.com';
$$;

revoke all on function public.can_read_loss_reports() from public, anon;
grant execute on function public.can_read_loss_reports() to authenticated;

drop policy if exists loss_reports_staff_select on public.loss_reports;
create policy loss_reports_staff_select on public.loss_reports
  for select
  to authenticated
  using (public.can_read_loss_reports());

drop policy if exists loss_report_media_staff_select on public.loss_report_media;
create policy loss_report_media_staff_select on public.loss_report_media
  for select
  to authenticated
  using (public.can_read_loss_reports());

revoke execute on function public.get_public_loss_report_by_number(text) from anon, authenticated;
