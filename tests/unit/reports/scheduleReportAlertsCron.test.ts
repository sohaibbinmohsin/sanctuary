import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('schedule report alerts cron', () => {
  it('feeds cron SQL to psql on stdin so runtime values interpolate', () => {
    const dir = mkdtempSync(join(tmpdir(), 'report-alerts-psql-'))
    const recordPath = join(dir, 'psql-call.json')
    const fakePsql = join(dir, 'psql')
    writeFileSync(
      fakePsql,
      `#!/usr/bin/env python3
import json, sys
json.dump({"argv": sys.argv[1:], "stdin": sys.stdin.read()}, open(${JSON.stringify(recordPath)}, "w"))
`,
    )
    chmodSync(fakePsql, 0o755)

    const result = spawnSync('python3', [resolve(process.cwd(), 'scripts/schedule-report-alerts-cron.py')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        DB_URL: 'postgresql://example.invalid/postgres',
        FUNCTIONS_BASE: 'https://example.supabase.co/functions/v1',
        KEYS_JSON: JSON.stringify([{ name: 'service_role', api_key: 'test-service-role' }]),
      },
    })

    expect(result.status).toBe(0)
    const recorded = JSON.parse(readFileSync(recordPath, 'utf8')) as {
      argv: string[]
      stdin: string
    }
    expect(recorded.argv).not.toContain('-c')
    expect(recorded.stdin).toContain(":'functions_base'")
    expect(recorded.stdin).toContain(":'service_role'")
    expect(recorded.argv).toContain('functions_base=https://example.supabase.co/functions/v1')
    expect(recorded.argv).toContain('service_role=test-service-role')
  })
})
