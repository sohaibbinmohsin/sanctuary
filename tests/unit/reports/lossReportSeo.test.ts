import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import { useLossReportSeo, LOSS_REPORT_SEO } from '@/features/reports/domain/reportSeo'

describe('loss report indexing', () => {
  it('keeps /report/loss out of the sitemap', () => {
    const sitemap = fs.readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')
    expect(sitemap).not.toContain('/report/loss')
    expect(sitemap).not.toContain('/report</loc>')
  })

  it('does not change the held /report indexing flag', () => {
    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(seoMeta).toContain('const ALLOW_REPORT_INDEXING = false')
    expect(seoMeta).toContain("route === 'track'")
  })

  it('rewrites /report/loss through seo-meta as a noindex loss route', () => {
    const vercel = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
    expect(vercel).toContain('/report/loss')
    expect(vercel).toContain('route=loss')
    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(seoMeta).toMatch(/route === ['"]loss['"]/)
    expect(seoMeta).toContain('noindex, nofollow')
  })
})

describe('useLossReportSeo', () => {
  const originalTitle = 'Sanctuary | Animal welfare network'

  beforeEach(() => {
    document.title = originalTitle
  })

  afterEach(() => {
    document.title = originalTitle
    document.querySelector('meta[name="robots"]')?.remove()
  })

  it('sets a sympathetic title and noindex robots tag', () => {
    const { unmount } = renderHook(() => useLossReportSeo())
    expect(document.title).toBe(LOSS_REPORT_SEO.title)
    expect(LOSS_REPORT_SEO.title).toMatch(/sorry for your loss/i)
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow',
    )
    unmount()
    expect(document.title).toBe(originalTitle)
  })
})
