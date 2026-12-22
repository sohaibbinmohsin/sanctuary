import { describe, it, expect } from 'vitest'
import {
  isPublicReportImageFile,
  sniffPublicReportMedia,
} from '@/features/reports/domain/publicReportImage'
import {
  isAllowedPublicReportImageContentType,
  resolvePublicReportPhotoUrl,
  sniffPublicReportMedia as sniffEdgePublicReportMedia,
} from '../../../supabase/functions/_shared/publicReportImage'

describe('public report image checks', () => {
  it('accepts image MIME types and rejects video', () => {
    expect(isPublicReportImageFile({ type: 'image/jpeg' })).toBe(true)
    expect(isPublicReportImageFile({ type: 'image/png' })).toBe(true)
    expect(isPublicReportImageFile({ type: 'video/mp4' })).toBe(false)
    expect(isPublicReportImageFile({ type: '' })).toBe(false)
  })

  it('recognizes JPEG magic bytes and rejects MP4 stored under a photo key', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    const mp4 = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32,
    ])
    expect(sniffPublicReportMedia(jpeg)).toBe('image')
    expect(sniffPublicReportMedia(mp4)).toBe('video')
    expect(sniffEdgePublicReportMedia(mp4)).toBe('video')
  })

  it('accepts only image content types and public report photo URLs on the server', () => {
    expect(isAllowedPublicReportImageContentType('image/jpeg')).toBe(true)
    expect(isAllowedPublicReportImageContentType('video/mp4')).toBe(false)
    expect(isAllowedPublicReportImageContentType(undefined)).toBe(false)
    expect(
      resolvePublicReportPhotoUrl(
        'https://sanctuary-photos.themohsinproject.org/public/reports/1a743a5b-6ace-4ab9-99ec-0b825adc3d99/bb783ee7-59dd-4735-8618-11848fc1b1dc.jpg',
      ),
    ).toContain('/public/reports/')
    expect(resolvePublicReportPhotoUrl('https://evil.example/video.mp4')).toBeNull()
  })
})
