import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  PUBLIC_REPORT_MAX_VIDEO_BYTES,
  PUBLIC_REPORT_MAX_VIDEO_SECONDS,
  PUBLIC_REPORT_VIDEO_LIMIT_ERROR,
  PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR,
  PUBLIC_REPORT_VIDEO_TOO_LONG_ERROR,
  isPublicReportVideoFile,
  publicReportObjectExtension,
  readPublicReportVideoDuration,
  validatePublicReportAttachment,
} from '@/features/reports/domain/publicReportMedia'
import {
  isAllowedPublicReportMedia,
  parsePublicReportVideoDuration,
  publicReportObjectKeyPattern,
  resolvePublicReportMediaUrl,
  sniffPublicReportMedia,
} from '../../../supabase/functions/_shared/publicReportImage'

function box(type: string, payload: Uint8Array): Uint8Array {
  const size = 8 + payload.length
  const out = new Uint8Array(size)
  out[0] = (size >>> 24) & 0xff
  out[1] = (size >>> 16) & 0xff
  out[2] = (size >>> 8) & 0xff
  out[3] = size & 0xff
  out[4] = type.charCodeAt(0)
  out[5] = type.charCodeAt(1)
  out[6] = type.charCodeAt(2)
  out[7] = type.charCodeAt(3)
  out.set(payload, 8)
  return out
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function minimalMp4(durationSeconds: number, timescale = 1000): Uint8Array {
  const ftypPayload = new Uint8Array([
    0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x00, 0x00, 0x69, 0x73, 0x6f, 0x6d,
  ])
  const mvhd = new Uint8Array(100)
  mvhd[12] = (timescale >>> 24) & 0xff
  mvhd[13] = (timescale >>> 16) & 0xff
  mvhd[14] = (timescale >>> 8) & 0xff
  mvhd[15] = timescale & 0xff
  const duration = Math.round(durationSeconds * timescale)
  mvhd[16] = (duration >>> 24) & 0xff
  mvhd[17] = (duration >>> 16) & 0xff
  mvhd[18] = (duration >>> 8) & 0xff
  mvhd[19] = duration & 0xff
  return concat(box('ftyp', ftypPayload), box('moov', box('mvhd', mvhd)))
}

function stubVideoDuration(duration: number) {
  const listeners: Record<string, Array<() => void>> = {}
  const video = {
    preload: '',
    duration,
    src: '',
    addEventListener(event: string, cb: () => void) {
      listeners[event] = listeners[event] ?? []
      listeners[event]!.push(cb)
    },
    removeEventListener() {},
    load() {
      for (const cb of listeners.loadedmetadata ?? []) cb()
    },
  }
  vi.stubGlobal('document', {
    createElement: () => video,
  })
  vi.stubGlobal('URL', {
    createObjectURL: () => 'blob:video',
    revokeObjectURL: () => {},
  })
}

describe('public report media caps', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('treats video MIME types as videos and keeps photos as images', () => {
    expect(isPublicReportVideoFile({ type: 'video/mp4' })).toBe(true)
    expect(isPublicReportVideoFile({ type: 'video/quicktime' })).toBe(true)
    expect(isPublicReportVideoFile({ type: 'image/jpeg' })).toBe(false)
  })

  it('uses a video extension for video bytes instead of forcing .jpg', () => {
    expect(publicReportObjectExtension({ type: 'video/mp4' })).toBe('mp4')
    expect(publicReportObjectExtension({ type: 'video/webm' })).toBe('webm')
    expect(publicReportObjectExtension({ type: 'video/quicktime' })).toBe('mov')
    expect(publicReportObjectExtension({ type: 'image/jpeg' })).toBe('jpg')
  })

  it('rejects a video larger than 25 MB with a clear error', async () => {
    const oversized = new File([new Uint8Array(8)], 'big.mp4', { type: 'video/mp4' })
    Object.defineProperty(oversized, 'size', { value: PUBLIC_REPORT_MAX_VIDEO_BYTES + 1 })
    const result = await validatePublicReportAttachment(oversized, [])
    expect(result).toEqual({ ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR })
  })

  it('rejects a video longer than 30 seconds with a clear error', async () => {
    stubVideoDuration(PUBLIC_REPORT_MAX_VIDEO_SECONDS + 0.2)
    const clip = new File(['mp4'], 'long.mp4', { type: 'video/mp4' })
    const result = await validatePublicReportAttachment(clip, [])
    expect(result).toEqual({ ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LONG_ERROR })
  })

  it('rejects a second video on the same report', async () => {
    stubVideoDuration(4)
    const first = new File(['mp4'], 'one.mp4', { type: 'video/mp4' })
    const second = new File(['mp4'], 'two.mp4', { type: 'video/mp4' })
    const result = await validatePublicReportAttachment(second, [{ blob: first }])
    expect(result).toEqual({ ok: false, error: PUBLIC_REPORT_VIDEO_LIMIT_ERROR })
  })

  it('accepts a short video within the size cap', async () => {
    stubVideoDuration(8)
    const clip = new File(['mp4'], 'short.mp4', { type: 'video/mp4' })
    await expect(validatePublicReportAttachment(clip, [])).resolves.toEqual({
      ok: true,
      kind: 'video',
    })
  })

  it('still accepts a photo', async () => {
    const photo = new File(['jpeg'], 'rescue.jpg', { type: 'image/jpeg' })
    await expect(validatePublicReportAttachment(photo, [])).resolves.toEqual({
      ok: true,
      kind: 'photo',
    })
  })

  it('reads MP4 duration from mvhd and sniffs MP4 as video', () => {
    const short = minimalMp4(12)
    const long = minimalMp4(31)
    expect(sniffPublicReportMedia(short)).toBe('video')
    expect(parsePublicReportVideoDuration(short)).toBe(12)
    expect(parsePublicReportVideoDuration(long)).toBe(31)
  })

  it('allows photo and video object keys and public URLs', () => {
    expect(
      publicReportObjectKeyPattern.test(
        'public/reports/1a743a5b-6ace-4ab9-99ec-0b825adc3d99/bb783ee7-59dd-4735-8618-11848fc1b1dc.jpg',
      ),
    ).toBe(true)
    expect(
      publicReportObjectKeyPattern.test(
        'public/reports/1a743a5b-6ace-4ab9-99ec-0b825adc3d99/bb783ee7-59dd-4735-8618-11848fc1b1dc.mp4',
      ),
    ).toBe(true)
    expect(
      resolvePublicReportMediaUrl(
        'https://sanctuary-photos.themohsinproject.org/public/reports/1a743a5b-6ace-4ab9-99ec-0b825adc3d99/bb783ee7-59dd-4735-8618-11848fc1b1dc.mp4',
      ),
    ).toContain('.mp4')
    expect(
      resolvePublicReportMediaUrl(
        'https://sanctuary-photos.themohsinproject.org/public/reports/1a743a5b-6ace-4ab9-99ec-0b825adc3d99/bb783ee7-59dd-4735-8618-11848fc1b1dc.jpg',
      ),
    ).toContain('.jpg')
  })

  it('allows matching image and video content types for upload', () => {
    expect(isAllowedPublicReportMedia('image/jpeg', 'jpg')).toBe(true)
    expect(isAllowedPublicReportMedia('video/mp4', 'mp4')).toBe(true)
    expect(isAllowedPublicReportMedia('video/mp4', 'jpg')).toBe(false)
    expect(isAllowedPublicReportMedia('image/jpeg', 'mp4')).toBe(false)
  })

  it('reads duration from a video element', async () => {
    stubVideoDuration(6.5)
    await expect(readPublicReportVideoDuration(new Blob(['mp4'], { type: 'video/mp4' }))).resolves.toBe(
      6.5,
    )
  })
})
