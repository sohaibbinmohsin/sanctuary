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

export type CasePdfInput = {
  report: RescueReport
  orgName: string
  logoDataUrl?: string | null
  linkedAnimal?: CasePdfLinkedAnimal | null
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

  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-10000px'
  container.style.top = '0'
  container.style.width = '794px'
  container.style.backgroundColor = '#ffffff'
  document.body.appendChild(container)

  const root = createRoot(container)
  try {
    root.render(
      createElement(CasePdfTemplate, {
        report: input.report,
        orgName: input.orgName,
        logoDataUrl: input.logoDataUrl,
        linkedAnimal: input.linkedAnimal,
        photos: templatePhotos,
        exportedAt,
      }),
    )

    // Allow React 19 + images to flush layout
    await new Promise((r) => setTimeout(r, 50))

    const dataUrl = await toPng(container, {
      cacheBust: true,
      backgroundColor: '#ffffff',
      pixelRatio: 2,
    })

    const img = await loadImage(dataUrl)
    const { jsPDF } = await import('jspdf')
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()

    const imgWidthMm = pageWidth
    const imgHeightMm = (img.height * imgWidthMm) / Math.max(img.width, 1)

    let remainingHeight = imgHeightMm
    let yOffset = 0
    pdf.addImage(dataUrl, 'PNG', 0, yOffset, imgWidthMm, imgHeightMm)
    remainingHeight -= pageHeight

    while (remainingHeight > 0.5) {
      yOffset -= pageHeight
      pdf.addPage()
      pdf.addImage(dataUrl, 'PNG', 0, yOffset, imgWidthMm, imgHeightMm)
      remainingHeight -= pageHeight
    }

    const blob = pdf.output('blob')
    return {
      blob,
      filename,
      skippedPhotos: skipped.length,
    }
  } finally {
    root.unmount()
    container.remove()
  }
}
