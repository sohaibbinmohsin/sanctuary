import { compressImage } from '@/shared/lib/r2/upload'

export const PUBLIC_REPORT_PHOTO_ONLY_ERROR =
  'Please choose a photo. Videos cannot be attached to a case report.'

export function isPublicReportImageFile(file: { type?: string | null }): boolean {
  return Boolean(file.type && file.type.startsWith('image/'))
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

export async function preparePublicReportPhoto(blob: Blob): Promise<Blob> {
  if (blob.type && !blob.type.startsWith('image/')) {
    throw new Error(PUBLIC_REPORT_PHOTO_ONLY_ERROR)
  }
  try {
    const compressed = await compressImage(blob)
    if (compressed.type && !compressed.type.startsWith('image/')) {
      throw new Error(PUBLIC_REPORT_PHOTO_ONLY_ERROR)
    }
    return compressed
  } catch (err) {
    if (err instanceof Error && err.message === PUBLIC_REPORT_PHOTO_ONLY_ERROR) {
      throw err
    }
    // Canvas/createImageBitmap can be unavailable; keep an original image blob.
    // Never upload a non-image payload as a photo.
    if (isPublicReportImageFile(blob)) {
      return blob
    }
    throw new Error(PUBLIC_REPORT_PHOTO_ONLY_ERROR)
  }
}
