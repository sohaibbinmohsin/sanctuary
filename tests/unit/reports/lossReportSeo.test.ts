import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import { useLossReportSeo, LOSS_REPORT_SEO } from '@/features/reports/domain/reportSeo'

describe('loss report indexing', () => {
  it('keeps /report/loss out of the sitemap', () => {
    const sitemap = fs.readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')
    expect(sitemap).not.toContain('/report/loss')
    expect(sitemap).toContain('/report</loc>')
  })

  it('keeps /report indexing enabled while track and loss stay noindex', () => {
    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(seoMeta).toContain('const ALLOW_REPORT_INDEXING = true')
    expect(seoMeta).toContain("route === 'track'")
    expect(seoMeta).toContain("route === 'loss'")
    expect(seoMeta).toContain('!isTrack && !isLoss && ALLOW_REPORT_INDEXING')
  })

  it('rewrites /report/loss through seo-meta as a noindex loss route', () => {
    const vercel = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
    expect(vercel).toContain('/report/loss')
    expect(vercel).toContain('route=loss')
    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(seoMeta).toMatch(/route === ['"]loss['"]/)
    expect(seoMeta).toContain('noindex, nofollow')
  })

  it('uses a dedicated loss share image while keeping /report images unchanged', () => {
    const ogPath = path.resolve(process.cwd(), 'public/og-loss.jpg')
    expect(fs.existsSync(ogPath)).toBe(true)
    expect(fs.statSync(ogPath).size).toBeGreaterThan(10 * 1024)

    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(seoMeta).toContain('/og-loss.jpg')
    expect(seoMeta).toContain('/og-report.jpg')
    expect(LOSS_REPORT_SEO.ogImage).toBe('/og-loss.jpg')

    const generator = fs.readFileSync(path.resolve(process.cwd(), 'scripts/generate-og-loss.mjs'), 'utf8')
    expect(generator).toContain('Animal welfare network')
    expect(generator).toContain('care for other animals')
    expect(generator).not.toContain('care for others')
    expect(generator).not.toContain('A free software by The Mohsin Project')
    expect(generator).not.toContain('border-bottom')
  })

  it('says care for other animals in the loss share and form descriptions', () => {
    const seoMeta = fs.readFileSync(path.resolve(process.cwd(), 'api/seo-meta.js'), 'utf8')
    expect(LOSS_REPORT_SEO.description).toMatch(/care for other animals/)
    expect(LOSS_REPORT_SEO.ogDescription).toMatch(/care for other animals/)
    expect(LOSS_REPORT_SEO.description).not.toMatch(/care for others(?! animals)/)
    expect(seoMeta).toContain('care for other animals')
    expect(seoMeta).not.toMatch(/care for others(?! animals)/)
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
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      '/og-loss.jpg',
    )
    expect(document.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(
      '/og-loss.jpg',
    )
    unmount()
    expect(document.title).toBe(originalTitle)
  })
})
