import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const workflow = readFileSync(
  path.resolve('.github/workflows/data-import.yml'),
  'utf8',
)

describe('Data import workflow', () => {
  it('downloads a workbook for the Coco Cares script and keeps CSV for AWS', () => {
    expect(workflow).toContain('scripts/import-coco-cares.mjs')
    expect(workflow).toContain('export?format=xlsx')
    expect(workflow).toContain('export?format=csv')
    expect(workflow).toContain('--xlsx')
    expect(workflow).toContain('--csv')
    expect(workflow).toMatch(/suffix="\.xlsx"|suffix=\.xlsx|\.xlsx/)
    expect(workflow).toContain('sanctuary-import-')
  })

  it('deletes both csv and xlsx temp files', () => {
    expect(workflow).toMatch(/sanctuary-import-\*\.csv/)
    expect(workflow).toMatch(/sanctuary-import-\*\.xlsx/)
  })
})
