import { describe, it, expect, vi, beforeEach } from 'vitest'
import { compressImage } from '@/shared/lib/r2/upload'
import { preparePublicReportPhoto } from '@/features/reports/domain/publicReportImage'

vi.mock('@/shared/lib/r2/upload', () => ({
  compressImage: vi.fn(),
}))

describe('preparePublicReportPhoto', () => {
  beforeEach(() => {
    vi.mocked(compressImage).mockReset()
  })

  it('returns a JPEG blob when compression succeeds', async () => {
    const jpeg = new Blob(['jpeg-bytes'], { type: 'image/jpeg' })
    vi.mocked(compressImage).mockResolvedValue(jpeg)
    const input = new Blob(['raw'], { type: 'image/jpeg' })
    await expect(preparePublicReportPhoto(input)).resolves.toBe(jpeg)
  })

  it('does not fall back to the original blob when decoding fails', async () => {
    vi.mocked(compressImage).mockRejectedValue(new Error('decode failed'))
    const video = new Blob(['mp4-bytes'], { type: 'video/mp4' })
    await expect(preparePublicReportPhoto(video)).rejects.toThrow(/photo/i)
  })
})
