export function isAllowedPublicReportImageContentType(
  contentType: string | null | undefined,
): boolean {
  if (!contentType) return false
  return contentType.split(';')[0]!.trim().toLowerCase().startsWith('image/')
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

const PUBLIC_REPORT_OBJECT_PATH =
  /(?:^|\/)public\/reports\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i

export function resolvePublicReportPhotoUrl(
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

export async function publicReportPhotoIsImage(
  photoKey: string,
  publicBase?: string | null,
): Promise<boolean> {
  const url = resolvePublicReportPhotoUrl(photoKey, publicBase)
  if (!url) return false
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-31' } })
    if (!res.ok && res.status !== 206) return false
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase()
    if (contentType.startsWith('video/')) {
      return false
    }
    const bytes = new Uint8Array(await res.arrayBuffer())
    return sniffPublicReportMedia(bytes) === 'image'
  } catch {
    return false
  }
}
