import { isPublicReportImageFile } from '@/features/reports/domain/publicReportImage'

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

export type PublicReportAttachmentKind = 'photo' | 'video'

export function isPublicReportVideoFile(file: { type?: string | null }): boolean {
  return Boolean(file.type && file.type.startsWith('video/'))
}

export function publicReportObjectExtension(file: {
  type?: string | null
  name?: string | null
}): 'jpg' | 'mp4' | 'webm' | 'mov' {
  const type = (file.type || '').toLowerCase()
  if (type.startsWith('video/')) {
    if (type.includes('webm')) return 'webm'
    if (type.includes('quicktime') || type.includes('mov')) return 'mov'
    return 'mp4'
  }
  const fromName = (file.name || '').split('.').pop()?.toLowerCase()
  if (fromName === 'webm') return 'webm'
  if (fromName === 'mov') return 'mov'
  if (fromName === 'mp4' || fromName === 'm4v') return 'mp4'
  return 'jpg'
}

export function publicReportUploadContentType(
  file: { type?: string | null },
  kind: PublicReportAttachmentKind,
): string {
  if (kind === 'photo') return 'image/jpeg'
  const type = (file.type || '').split(';')[0]!.trim().toLowerCase()
  if (type.startsWith('video/')) return type
  return 'video/mp4'
}

export function readPublicReportVideoDuration(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const video = document.createElement('video')
    video.preload = 'metadata'
    const cleanup = () => {
      URL.revokeObjectURL(url)
    }
    const fail = () => {
      cleanup()
      reject(new Error(PUBLIC_REPORT_VIDEO_UNREADABLE_ERROR))
    }
    video.addEventListener('loadedmetadata', () => {
      const duration = video.duration
      cleanup()
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error(PUBLIC_REPORT_VIDEO_UNREADABLE_ERROR))
        return
      }
      resolve(duration)
    })
    video.addEventListener('error', fail)
    video.src = url
    video.load()
  })
}

export async function validatePublicReportAttachment(
  file: File,
  existing: Array<{ blob: Blob }>,
): Promise<{ ok: true; kind: PublicReportAttachmentKind } | { ok: false; error: string }> {
  if (isPublicReportImageFile(file)) {
    return { ok: true, kind: 'photo' }
  }
  if (!isPublicReportVideoFile(file)) {
    return { ok: false, error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }
  }
  if (file.size > PUBLIC_REPORT_MAX_VIDEO_BYTES) {
    return { ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR }
  }
  const existingVideos = existing.filter((item) => isPublicReportVideoFile(item.blob)).length
  if (existingVideos >= PUBLIC_REPORT_MAX_VIDEOS) {
    return { ok: false, error: PUBLIC_REPORT_VIDEO_LIMIT_ERROR }
  }
  try {
    const duration = await readPublicReportVideoDuration(file)
    if (duration > PUBLIC_REPORT_MAX_VIDEO_SECONDS) {
      return { ok: false, error: PUBLIC_REPORT_VIDEO_TOO_LONG_ERROR }
    }
  } catch {
    return { ok: false, error: PUBLIC_REPORT_VIDEO_UNREADABLE_ERROR }
  }
  return { ok: true, kind: 'video' }
}
