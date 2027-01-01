import { describe, it, expect, vi, beforeEach } from 'vitest'
import JSZip from 'jszip'
import { fetchExportMedia } from '@/shared/lib/export/mediaFetch'
import { buildDataControlsZip } from '@/shared/lib/export/archiveBuilder'

vi.mock('@/features/photos/domain/photos', () => ({
  getLocalPhoto: vi.fn(async (id: string) =>
    id === 'local-1' ? new Blob(['local-bytes'], { type: 'image/jpeg' }) : null,
  ),
  storeLocalPhoto: vi.fn(async () => undefined),
}))

vi.mock('@/features/ledger/domain/attachments', () => ({
  getLocalAttachment: vi.fn(async () => null),
}))

vi.mock('@/shared/lib/r2/upload', () => ({
  publicPhotoUrl: vi.fn((key: string | null | undefined) =>
    key ? `https://r2.example.com/${key}` : null,
  ),
}))

describe('mediaFetch & archiveBuilder', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches local media, skips failed remote URLs without throwing, and reports progress', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(new Blob(['remote-bytes']), { status: 200 }))
      .mockRejectedValueOnce(new Error('CORS blocked'))
      .mockRejectedValueOnce(new Error('CORS blocked'))
      .mockResolvedValueOnce(new Response(new Blob(['proxy-bytes']), { status: 200 }))
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockRejectedValueOnce(new Error('Proxy offline'))

    const progressCalls: Array<[number, number]> = []
    const result = await fetchExportMedia(
      [
        { id: 'local-1', kind: 'report', r2Key: 'https://r2.example.com/1.jpg', zipPath: 'reports/PR-1.jpg' },
        { id: 'remote-ok', kind: 'animal', r2Key: 'https://r2.example.com/2.jpg', zipPath: 'animals/A-2.jpg' },
        { id: 'remote-proxy', kind: 'report', r2Key: 'https://r2.example.com/2b.jpg', zipPath: 'reports/PR-2b.jpg' },
        { id: 'remote-fail', kind: 'ledger', r2Key: 'https://r2.example.com/3.jpg', zipPath: 'ledger/L-3.jpg' },
      ],
      (done, total) => progressCalls.push([done, total]),
    )

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/media-proxy?url='),
      expect.any(Object),
    )
    expect(result.files).toHaveLength(3)
    expect(result.files.map((f) => f.zipPath)).toEqual([
      'reports/PR-1.jpg',
      'animals/A-2.jpg',
      'reports/PR-2b.jpg',
    ])
    expect(result.skipped).toHaveLength(1)
    expect(result.skipped[0].id).toBe('remote-fail')
    expect(progressCalls).toEqual([
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 4],
    ])
  })

  it('builds a structured zip with csv/, json/manifest.json, reports.xlsx, and media/', async () => {
    const blob = await buildDataControlsZip({
      csvFiles: [{ name: 'rescue_reports.csv', content: 'report_number\nPR-1' }],
      jsonFiles: [{ name: 'rescue_reports.json', data: [{ report_number: 'PR-1' }] }],
      manifest: {
        exportedAt: '2026-12-16T10:00:00Z',
        orgName: 'PARC',
        exportedBy: 'admin@parc.org',
        filters: { includeArchived: false },
        counts: { rescue_reports: 1 },
        skippedMediaCount: 0,
      },
      reportsWorkbookBlob: new Blob(['xlsx-bytes']),
      mediaFiles: [
        {
          id: 'p1',
          kind: 'report',
          zipPath: 'reports/PR-1-p1.jpg',
          blob: new Blob(['img']),
        },
      ],
    })

    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.onerror = () => reject(reader.error)
      reader.readAsArrayBuffer(blob)
    })
    const zip = await JSZip.loadAsync(buf)
    expect(zip.file('csv/rescue_reports.csv')).not.toBeNull()
    expect(zip.file('json/rescue_reports.json')).not.toBeNull()
    expect(zip.file('json/manifest.json')).not.toBeNull()
    expect(zip.file('reports.xlsx')).not.toBeNull()
    expect(zip.file('media/reports/PR-1-p1.jpg')).not.toBeNull()

    const manifestText = await zip.file('json/manifest.json')!.async('string')
    expect(JSON.parse(manifestText).orgName).toBe('PARC')
  })
})
