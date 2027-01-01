import JSZip from 'jszip'
import type { ExportCsvFile } from './zipImages'
import type { ExportMediaFile } from './mediaFetch'

export type ExportJsonFile = {
  name: string
  data: unknown
}

export type ExportManifest = {
  exportedAt: string
  orgName: string
  exportedBy: string
  filters: Record<string, unknown>
  counts: Record<string, number>
  skippedMediaCount: number
}

export type DataControlsZipInput = {
  csvFiles: ExportCsvFile[]
  jsonFiles: ExportJsonFile[]
  manifest: ExportManifest
  reportsWorkbookBlob?: Blob | null
  mediaFiles: ExportMediaFile[]
}

export async function buildDataControlsZip(
  input: DataControlsZipInput,
  onProgress?: (phase: string, done: number, total: number) => void,
): Promise<Blob> {
  const zip = new JSZip()

  const csvFolder = zip.folder('csv')
  for (const file of input.csvFiles) {
    csvFolder?.file(file.name, file.content)
  }

  const jsonFolder = zip.folder('json')
  for (const file of input.jsonFiles) {
    jsonFolder?.file(file.name, JSON.stringify(file.data, null, 2))
  }
  jsonFolder?.file('manifest.json', JSON.stringify(input.manifest, null, 2))

  if (input.reportsWorkbookBlob) {
    zip.file('reports.xlsx', input.reportsWorkbookBlob)
  }

  const mediaFolder = zip.folder('media')
  for (const media of input.mediaFiles) {
    mediaFolder?.file(media.zipPath, media.blob)
  }

  onProgress?.('Building archive…', 0, 100)
  const blob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.('Building archive…', Math.round(meta.percent), 100)
  })
  onProgress?.('Building archive…', 100, 100)
  return blob
}
