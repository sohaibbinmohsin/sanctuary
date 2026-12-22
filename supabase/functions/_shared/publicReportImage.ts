export const PUBLIC_REPORT_MAX_ATTACHMENTS = 5
export const PUBLIC_REPORT_MAX_VIDEOS = 1
export const PUBLIC_REPORT_MAX_VIDEO_BYTES = 25 * 1024 * 1024
export const PUBLIC_REPORT_MAX_VIDEO_SECONDS = 30

export const PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR = 'Videos must be 25 MB or smaller.'
export const PUBLIC_REPORT_VIDEO_TOO_LONG_ERROR = 'Videos must be 30 seconds or shorter.'
export const PUBLIC_REPORT_VIDEO_LIMIT_ERROR = 'You can attach at most 1 video.'
export const PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR =
  'Please attach a photo or a short video.'
export const PUBLIC_REPORT_VIDEO_UNREADABLE_ERROR =
  'Could not read this video. Please attach a video that is 30 seconds or shorter.'

export function isAllowedPublicReportImageContentType(
  contentType: string | null | undefined,
): boolean {
  if (!contentType) return false
  return contentType.split(';')[0]!.trim().toLowerCase().startsWith('image/')
}

export function isAllowedPublicReportVideoContentType(
  contentType: string | null | undefined,
): boolean {
  if (!contentType) return false
  return contentType.split(';')[0]!.trim().toLowerCase().startsWith('video/')
}

export function publicReportKeyExtension(key: string): string | null {
  const match = key.trim().toLowerCase().match(/\.([a-z0-9]+)$/)
  return match?.[1] ?? null
}

export function isAllowedPublicReportMedia(
  contentType: string | null | undefined,
  extension: string | null | undefined,
): boolean {
  const ext = (extension ?? '').toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg') {
    return isAllowedPublicReportImageContentType(contentType)
  }
  if (ext === 'mp4' || ext === 'webm' || ext === 'mov' || ext === 'm4v') {
    return isAllowedPublicReportVideoContentType(contentType)
  }
  return false
}

export function sniffPublicReportMedia(
  bytes: Uint8Array,
): 'image' | 'video' | 'unknown' {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image'
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image'
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return 'image'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image'
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return 'video'
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!)
    if (['heic', 'heif', 'mif1', 'msf1', 'heix', 'hevc'].includes(brand)) {
      return 'image'
    }
    return 'video'
  }
  return 'unknown'
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  )
}

function readUint64(bytes: Uint8Array, offset: number): number {
  const high = readUint32(bytes, offset)
  const low = readUint32(bytes, offset + 4)
  return high * 2 ** 32 + low
}

function parseIsoBmffDuration(bytes: Uint8Array): number | null {
  const visit = (start: number, end: number): number | null => {
    let offset = start
    while (offset + 8 <= end) {
      let size = readUint32(bytes, offset)
      const type = String.fromCharCode(
        bytes[offset + 4]!,
        bytes[offset + 5]!,
        bytes[offset + 6]!,
        bytes[offset + 7]!,
      )
      let header = 8
      if (size === 1) {
        if (offset + 16 > end) return null
        size = readUint64(bytes, offset + 8)
        header = 16
      } else if (size === 0) {
        size = end - offset
      }
      if (size < header || offset + size > end) return null
      const payloadStart = offset + header
      const payloadEnd = offset + size
      if (type === 'moov' || type === 'trak' || type === 'mdia') {
        const nested = visit(payloadStart, payloadEnd)
        if (nested != null) return nested
      }
      if (type === 'mvhd' && payloadEnd - payloadStart >= 20) {
        const version = bytes[payloadStart]!
        if (version === 1) {
          if (payloadEnd - payloadStart < 32) return null
          const timescale = readUint32(bytes, payloadStart + 20)
          const duration = readUint64(bytes, payloadStart + 24)
          if (!timescale) return null
          return duration / timescale
        }
        const timescale = readUint32(bytes, payloadStart + 12)
        const duration = readUint32(bytes, payloadStart + 16)
        if (!timescale) return null
        return duration / timescale
      }
      offset += size
    }
    return null
  }
  return visit(0, bytes.length)
}

function readEbmlVint(bytes: Uint8Array, offset: number): { value: number; length: number } | null {
  if (offset >= bytes.length) return null
  const first = bytes[offset]!
  let length = 1
  let mask = 0x80
  while (length <= 8 && (first & mask) === 0) {
    length += 1
    mask >>= 1
  }
  if (length > 8 || offset + length > bytes.length) return null
  let value = first & (mask - 1)
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[offset + i]!
  }
  return { value, length }
}

function parseWebmDuration(bytes: Uint8Array): number | null {
  let timecodeScale = 1_000_000
  let duration: number | null = null
  for (let i = 0; i < bytes.length - 3; i++) {
    if (bytes[i] === 0x2a && bytes[i + 1] === 0xd7 && bytes[i + 2] === 0xb1) {
      const size = readEbmlVint(bytes, i + 3)
      if (!size) continue
      const start = i + 3 + size.length
      if (start + size.value > bytes.length || size.value < 1 || size.value > 8) continue
      let scale = 0
      for (let b = 0; b < size.value; b++) scale = scale * 256 + bytes[start + b]!
      if (scale > 0) timecodeScale = scale
    }
    if (bytes[i] === 0x44 && bytes[i + 1] === 0x89) {
      const size = readEbmlVint(bytes, i + 2)
      if (!size) continue
      const start = i + 2 + size.length
      if (size.value === 4 && start + 4 <= bytes.length) {
        const view = new DataView(bytes.buffer, bytes.byteOffset + start, 4)
        duration = view.getFloat32(0)
      } else if (size.value === 8 && start + 8 <= bytes.length) {
        const view = new DataView(bytes.buffer, bytes.byteOffset + start, 8)
        duration = view.getFloat64(0)
      }
    }
  }
  if (duration == null || !Number.isFinite(duration) || duration <= 0) return null
  return (duration * timecodeScale) / 1_000_000_000
}

export function parsePublicReportVideoDuration(bytes: Uint8Array): number | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return parseWebmDuration(bytes)
  }
  return parseIsoBmffDuration(bytes)
}

export const publicReportObjectKeyPattern =
  /^public\/reports\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|mp4|webm|mov)$/i

const PUBLIC_REPORT_OBJECT_PATH =
  /(?:^|\/)public\/reports\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|mp4|webm|mov)$/i

export function resolvePublicReportMediaUrl(
  photoKey: string,
  publicBase?: string | null,
): string | null {
  const raw = photoKey.trim()
  if (!raw) return null
  let path = raw
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      path = new URL(raw).pathname.replace(/^\/+/, '')
    } catch {
      return null
    }
  } else {
    path = raw.replace(/^\/+/, '')
  }
  if (!PUBLIC_REPORT_OBJECT_PATH.test(path)) return null
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw
  const base = (publicBase ?? '').replace(/\/$/, '')
  if (!base) return null
  return `${base}/${path}`
}

export function resolvePublicReportPhotoUrl(
  photoKey: string,
  publicBase?: string | null,
): string | null {
  return resolvePublicReportMediaUrl(photoKey, publicBase)
}

export type PublicReportMediaInspection =
  | { ok: true; kind: 'image' | 'video'; size: number; durationSeconds: number | null }
  | { ok: false; error: string }

export async function inspectPublicReportMedia(
  photoKey: string,
  publicBase?: string | null,
): Promise<PublicReportMediaInspection> {
  const url = resolvePublicReportMediaUrl(photoKey, publicBase)
  if (!url) return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
  try {
    const range = await fetch(url, { headers: { Range: 'bytes=0-31' } })
    if (!range.ok && range.status !== 206) {
      return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
    }
    const preview = new Uint8Array(await range.arrayBuffer())
    const kind = sniffPublicReportMedia(preview)
    if (kind === 'unknown') {
      return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
    }
    const contentRange = range.headers.get('content-range') ?? ''
    const rangeTotal = Number(contentRange.split('/')[1] ?? '')
    const headerSize = Number(range.headers.get('content-length') ?? '')
    const knownSize =
      Number.isFinite(rangeTotal) && rangeTotal > 0
        ? rangeTotal
        : Number.isFinite(headerSize) && headerSize > 32
          ? headerSize
          : 0
    if (kind === 'video' && knownSize > PUBLIC_REPORT_MAX_VIDEO_BYTES) {
      return { ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR }
    }
    if (kind === 'image') {
      const size = knownSize > 0 ? knownSize : preview.length
      return { ok: true, kind: 'image', size, durationSeconds: null }
    }

    const full = await fetch(url)
    if (!full.ok) {
      return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
    }
    const bytes = new Uint8Array(await full.arrayBuffer())
    if (bytes.byteLength > PUBLIC_REPORT_MAX_VIDEO_BYTES) {
      return { ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR }
    }
    if (sniffPublicReportMedia(bytes) !== 'video') {
      return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
    }
    const durationSeconds = parsePublicReportVideoDuration(bytes)
    if (durationSeconds == null) {
      return { ok: false, error: PUBLIC_REPORT_VIDEO_UNREADABLE_ERROR }
    }
    if (durationSeconds > PUBLIC_REPORT_MAX_VIDEO_SECONDS) {
      return { ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LONG_ERROR }
    }
    return { ok: true, kind: 'video', size: bytes.byteLength, durationSeconds }
  } catch {
    return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
  }
}

export async function publicReportPhotoIsImage(
  photoKey: string,
  publicBase?: string | null,
): Promise<boolean> {
  const inspected = await inspectPublicReportMedia(photoKey, publicBase)
  return inspected.ok && inspected.kind === 'image'
}
