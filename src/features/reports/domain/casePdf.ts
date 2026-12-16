import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { toPng } from 'html-to-image'
import type { RescueReport, ReportPhoto } from '@/features/reports/domain/rescueReports'
import { fetchExportMedia } from '@/shared/lib/export/mediaFetch'
import {
  CasePdfTemplate,
  type CasePdfLinkedAnimal,
  type CasePdfPhoto,
} from '@/features/reports/components/CasePdfTemplate'

export const CASE_PDF_FOOTER_TEXT =
  'Sanctuary, a free software by The Mohsin Project Global'

export type CasePdfInput = {
  report: RescueReport
  orgName: string
  orgInitials?: string | null
  logoDataUrl?: string | null
  linkedAnimal?: CasePdfLinkedAnimal | null
  linkedAnimals?: CasePdfLinkedAnimal[]
  photos: ReportPhoto[]
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = src
  })
}

async function loadTmpLogoPng(): Promise<string | null> {
  if (typeof document === 'undefined') return null
  try {
    const img = await loadImage('/mohsin-project-logo.svg')
    const w = 140
    const h = 80
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

async function waitForPaintAndImages(rootEl: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {})
  }
  const imgs = Array.from(rootEl.querySelectorAll('img'))
  await Promise.all(
    imgs.map((img) =>
      typeof img.decode === 'function'
        ? img.decode().catch(() => {})
        : Promise.resolve(),
    ),
  )
  await new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    } else {
      setTimeout(resolve, 20)
    }
  })
}

export async function exportCasePdf(
  input: CasePdfInput,
): Promise<{ blob: Blob; filename: string; skippedPhotos: number }> {
  const mediaItems = input.photos.map((p) => ({
    id: p.id,
    kind: 'report' as const,
    r2Key: p.r2_key,
    zipPath: `reports/${p.id}.jpg`,
  }))

  const { files, skipped } =
    mediaItems.length > 0
      ? await fetchExportMedia(mediaItems)
      : { files: [], skipped: [] }

  const urlById = new Map<string, string>()
  for (const f of files) {
    urlById.set(f.id, await blobToDataUrl(f.blob))
  }

  const templatePhotos: CasePdfPhoto[] = input.photos.map((p) => ({
    id: p.id,
    dataUrl: urlById.get(p.id) ?? null,
  }))

  const exportedAt = new Date().toISOString()
  const dateStamp = exportedAt.slice(0, 10)
  const filename = `case-${input.report.report_number}-${dateStamp}.pdf`

  // Render on-screen in a non-interactive overlay so Chromium paints and decodes fonts/images.
  const host = document.createElement('div')
  host.style.position = 'fixed'
  host.style.left = '0'
  host.style.top = '0'
  host.style.width = '794px'
  host.style.zIndex = '99999'
  host.style.pointerEvents = 'none'
  host.style.opacity = '0.01'
  host.style.backgroundColor = '#ffffff'
  document.body.appendChild(host)

  const root = createRoot(host)
  try {
    root.render(
      createElement(CasePdfTemplate, {
        report: input.report,
        orgName: input.orgName,
        orgInitials: input.orgInitials,
        logoDataUrl: input.logoDataUrl,
        linkedAnimal: input.linkedAnimal,
        linkedAnimals: input.linkedAnimals,
        photos: templatePhotos,
        exportedAt,
      }),
    )

    await waitForPaintAndImages(host)

    const sections = Array.from(
      host.querySelectorAll<HTMLElement>('[data-pdf-section]'),
    )
    const captureTargets =
      sections.length > 0
        ? sections
        : [host.querySelector<HTMLElement>('[data-pdf-root]') ?? host]

    const { jsPDF } = await import('jspdf')
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const marginX = 8
    const marginTop = 10
    const marginBottom = 16
    const contentWidth = pageWidth - marginX * 2
    const usableHeight = pageHeight - marginTop - marginBottom

    let cursorY = marginTop
    let hasContentOnPage = false

    for (const target of captureTargets) {
      const dataUrl = await toPng(target, {
        cacheBust: false,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        style: {
          margin: '0',
          transform: 'none',
        },
      })
      const img = await loadImage(dataUrl)
      const imgHeightMm = (img.height * contentWidth) / Math.max(img.width, 1)

      if (imgHeightMm <= usableHeight) {
        if (hasContentOnPage && cursorY + imgHeightMm > pageHeight - marginBottom) {
          pdf.addPage()
          cursorY = marginTop
        }
        pdf.addImage(dataUrl, 'PNG', marginX, cursorY, contentWidth, imgHeightMm)
        cursorY += imgHeightMm + 4
        hasContentOnPage = true
      } else {
        if (hasContentOnPage) {
          pdf.addPage()
          cursorY = marginTop
        }
        let remaining = imgHeightMm
        let offset = marginTop
        pdf.addImage(dataUrl, 'PNG', marginX, offset, contentWidth, imgHeightMm)
        remaining -= usableHeight
        while (remaining > 0.5) {
          offset -= usableHeight
          pdf.addPage()
          pdf.addImage(dataUrl, 'PNG', marginX, offset, contentWidth, imgHeightMm)
          remaining -= usableHeight
        }
        cursorY = marginTop + (imgHeightMm % usableHeight || usableHeight) + 4
        hasContentOnPage = true
      }
    }

    // Draw accreditation footer + TMPG logo at the bottom of every PDF page
    const tmpgLogoPng = await loadTmpLogoPng()
    const totalPages =
      typeof pdf.getNumberOfPages === 'function' ? pdf.getNumberOfPages() : 1
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (typeof pdf.setPage === 'function') {
        pdf.setPage(pageNum)
      }
      const lineY = pageHeight - 13
      const textY = pageHeight - 7.5
      pdf.setDrawColor?.(228, 228, 231)
      pdf.line?.(marginX, lineY, pageWidth - marginX, lineY)
      pdf.setFontSize?.(8.5)
      pdf.setTextColor?.(113, 113, 122)
      const textWidth =
        typeof pdf.getTextWidth === 'function'
          ? pdf.getTextWidth(CASE_PDF_FOOTER_TEXT)
          : 78
      const logoW = tmpgLogoPng ? 7.5 : 0
      const logoH = 4.3
      const gap = tmpgLogoPng ? 2 : 0
      const totalWidth = textWidth + gap + logoW
      const startX = (pageWidth - totalWidth) / 2
      pdf.text?.(CASE_PDF_FOOTER_TEXT, startX, textY)
      if (tmpgLogoPng) {
        pdf.addImage(tmpgLogoPng, 'PNG', startX + textWidth + gap, textY - 3.3, logoW, logoH)
      }
    }

    const blob = pdf.output('blob')
    return {
      blob,
      filename,
      skippedPhotos: skipped.length,
    }
  } finally {
    root.unmount()
    host.remove()
  }
}
