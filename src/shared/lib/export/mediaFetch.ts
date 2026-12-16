import { getLocalPhoto } from '@/features/photos/domain/photos'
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
        try {
          const res = await fetch(url)
          if (res.ok) {
            blob = await res.blob()
          } else {
            reason = `http_${res.status}`
          }
        } catch (err) {
          reason = err instanceof Error ? err.message : 'fetch_failed'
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
