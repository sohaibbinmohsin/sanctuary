#!/usr/bin/env python3
"""Store report-alert runtime config and schedule the 5-minute cron.

Called only by .github/workflows/supabase-production.yml on main.
Does not print the service role key or database URL.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys


def service_role_from_keys(payload: object) -> str:
    if not isinstance(payload, list):
        return ""
    for key in payload:
        if not isinstance(key, dict):
            continue
        name = str(key.get("name") or "").lower()
        kid = str(key.get("id") or "").lower()
        template = key.get("secret_jwt_template") or {}
        role = str(template.get("role") or "").lower() if isinstance(template, dict) else ""
        is_service_role = (
            name in ("service_role", "service_role key")
            or kid == "service_role"
            or role == "service_role"
            or (key.get("type") == "secret" and "service" in name)
        )
        api_key = key.get("api_key") or ""
        if is_service_role and api_key:
            return str(api_key)
    return ""


SQL = """
insert into public.report_alert_runtime (id, functions_base_url, service_role_key, updated_at)
values (1, :'functions_base', :'service_role', now())
on conflict (id) do update
  set functions_base_url = excluded.functions_base_url,
      service_role_key = excluded.service_role_key,
      updated_at = now();

do $cron$
declare
  jid integer;
begin
  for jid in select jobid from cron.job where jobname = 'sanctuary-report-alerts'
  loop
    perform cron.unschedule(jid);
  end loop;
end
$cron$;

select cron.schedule(
  'sanctuary-report-alerts',
  '*/5 * * * *',
  $cmd$
  select net.http_post(
    url := (select rtrim(functions_base_url, '/') || '/report-alerts' from public.report_alert_runtime where id = 1),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select service_role_key from public.report_alert_runtime where id = 1)
    ),
    body := '{"mode":"dispatch"}'::jsonb
  );
  $cmd$
);
"""


def main() -> int:
    db_url = os.environ.get("DB_URL", "")
    functions_base = os.environ.get("FUNCTIONS_BASE", "")
    keys_json = os.environ.get("KEYS_JSON", "")
    if not db_url or not functions_base or not keys_json:
        print("::error::Missing DB_URL, FUNCTIONS_BASE, or KEYS_JSON.", file=sys.stderr)
        return 1

    service_role = service_role_from_keys(json.loads(keys_json))
    if not service_role:
        print("::error::Could not read the production service role key from the Supabase API.", file=sys.stderr)
        return 1

    # psql interpolates :'variables' from stdin or a file. It does not do that for -c.
    subprocess.run(
        [
            "psql",
            db_url,
            "-v",
            "ON_ERROR_STOP=1",
            "-v",
            f"functions_base={functions_base}",
            "-v",
            f"service_role={service_role}",
        ],
        input=SQL,
        text=True,
        check=True,
    )
    print("Scheduled report-alerts cron. Existing checklist-reminders jobs are left unchanged.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
