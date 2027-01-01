import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const FOOTER_WRAP = 'width: min(100% - 2.5rem, 72rem)'

function readSrc(relativePath: string) {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

describe('public header and footer logo alignment', () => {
  it('uses the footer wrap width for the legal page header', () => {
    const footer = readSrc('src/shared/ui/SanctuaryFooter.css')
    const legal = readSrc('src/features/legal/legal.css')
    expect(footer).toContain(FOOTER_WRAP)
    expect(legal).toMatch(/\.legal-page__header-inner[\s\S]*width:\s*min\(100% - 2\.5rem, 72rem\)/)
  })

  it('uses the footer wrap width for the case tracking header', () => {
    const track = readSrc('src/features/reports/publicReport.css')
    const headerInner = track.match(/\.public-track-page__header-inner\s*\{[^}]+\}/)?.[0] ?? ''
    expect(headerInner).toMatch(/width:\s*min\(100% - 2\.5rem, 72rem\)/)
    expect(headerInner).not.toMatch(/max-width:\s*820px/)
  })
})
