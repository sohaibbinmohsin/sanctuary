import { getLocalPhoto, storeLocalPhoto } from '@/features/photos/domain/photos'
import { getLocalAttachment } from '@/features/ledger/domain/attachments'
import { publicPhotoUrl } from '@/shared/lib/r2/upload'

export type ExportMediaKind = 'animal' | 'report' | 'ledger'

export type ExportMediaItem = {
  id: string
  kind: ExportMediaKind
  r2Key?: string | null
  zipPath: string
}

export type ExportMediaFile = {
  id: string
  kind: ExportMediaKind
  zipPath: string
  blob: Blob
}

export type SkippedMediaItem = {
  id: string
  kind: ExportMediaKind
  zipPath: string
  reason: string
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

async function fetchRemoteBlob(url: string): Promise<{ blob: Blob | null; reason: string }> {
  let lastReason = 'fetch_failed'
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { cache: 'no-store', mode: 'cors' })
      if (res.ok) {
        return { blob: await res.blob(), reason: '' }
      }
      lastReason = `http_${res.status}`
      if (res.status >= 400 && res.status < 500) {
        break
      }
    } catch (err) {
      lastReason = err instanceof Error ? err.message : 'fetch_failed'
    }
  }

  // Fallback through same-origin Vercel proxy if R2 GET CORS blocked browser fetch
  if (typeof window !== 'undefined' && url.startsWith('https://')) {
    try {
      const proxyUrl = `/api/media-proxy?url=${encodeURIComponent(url)}`
      const res = await fetch(proxyUrl, { cache: 'no-store' })
      if (res.ok) {
        return { blob: await res.blob(), reason: '' }
      }
      lastReason = `proxy_http_${res.status}`
    } catch (err) {
      lastReason = err instanceof Error ? err.message : lastReason
    }
  }

  return { blob: null, reason: lastReason }
}

export async function fetchExportMedia(
  items: ExportMediaItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ files: ExportMediaFile[]; skipped: SkippedMediaItem[] }> {
  const files: ExportMediaFile[] = []
  const skipped: SkippedMediaItem[] = []
  const total = items.length

  for (let i = 0; i < total; i++) {
    const item = items[i]
    let blob: Blob | null = null
    let reason = 'not_cached_or_unavailable'

    try {
      blob =
        item.kind === 'ledger'
          ? await getLocalAttachment(item.id)
          : await getLocalPhoto(item.id)
    } catch {
      blob = null
    }

    if (!blob && item.r2Key) {
      const url = publicPhotoUrl(item.r2Key)
      if (url) {
        const fetched = await fetchRemoteBlob(url)
        blob = fetched.blob
        if (fetched.reason) reason = fetched.reason
        if (blob && item.kind !== 'ledger') {
          await storeLocalPhoto(item.id, blob).catch(() => {})
        }
      }
    }

    if (blob) {
      files.push({
        id: item.id,
        kind: item.kind,
        zipPath: item.zipPath,
        blob,
      })
    } else {
      skipped.push({
        id: item.id,
        kind: item.kind,
        zipPath: item.zipPath,
        reason,
      })
    }

    onProgress?.(i + 1, total)
    if ((i + 1) % 5 === 0) {
      await yieldToMain()
    }
  }

  return { files, skipped }
}
