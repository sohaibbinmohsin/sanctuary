export const LOSS_REPORT_QUESTIONS = [
  {
    id: 'food',
    prompt: 'What did the animal eat? A brand name or homemade food is enough.',
    missingError: 'Please type or record an answer for what the animal ate.',
  },
  {
    id: 'medicine',
    prompt: 'Has the animal recently had medicine, dewormer, or vaccine?',
    missingError: 'Please type or record an answer about recent medicine, dewormer, or vaccine.',
  },
  {
    id: 'recentChange',
    prompt: 'Was there any new food, treat, water, or litter in the last few days?',
    missingError: 'Please type or record an answer about new food, treat, water, or litter.',
  },
  {
    id: 'otherAnimals',
    prompt: 'Are other animals in the home or nearby sick, or have any died?',
    missingError: 'Please type or record an answer about other animals nearby.',
  },
] as const

export type LossQuestionId = (typeof LOSS_REPORT_QUESTIONS)[number]['id']

export type LossAnswerInput = {
  text?: string | null
  audioKey?: string | null
}

export type LossMediaInput = {
  key?: string | null
  kind?: string | null
}

export type LossReportPayloadInput = {
  honeypot?: string
  city?: string | null
  locationArea?: string | null
  locationLandmark?: string | null
  latitude?: number | null
  longitude?: number | null
  placeText?: string | null
  foundAt?: string | null
  placeAudioKey?: string | null
  whenAudioKey?: string | null
  answers?: Partial<Record<LossQuestionId, LossAnswerInput>>
  reporterName?: string | null
  reporterPhone?: string | null
  reporterCnic?: string | null
  shareAcknowledged?: boolean | null
  media?: LossMediaInput[]
}

export type ValidatedLossAnswer = {
  text: string | null
  audioKey: string | null
}

export type ValidatedLossMedia = {
  key: string
  kind: 'photo' | 'video'
}

export type ValidatedLossReportPayload = {
  city: string
  locationArea: string
  locationLandmark: string | null
  latitude: number | null
  longitude: number | null
  placeText: string | null
  foundAt: string | null
  placeAudioKey: string | null
  whenAudioKey: string | null
  answers: Record<LossQuestionId, ValidatedLossAnswer>
  reporterName: string
  reporterPhone: string
  reporterCnic: string
  shareAcknowledged: true
  media: ValidatedLossMedia[]
}

const LOSS_MEDIA_KEY =
  /^public\/loss\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|mp4|webm|mov)$/i
const LOSS_AUDIO_KEY =
  /^public\/loss\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webm|ogg|mp3|m4a|mp4)$/i

function trimOrNull(value?: string | null): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

function isLossAudioKey(value?: string | null): boolean {
  return Boolean(value && LOSS_AUDIO_KEY.test(value.trim()))
}

function asCoordinate(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

function mediaKindFromKey(key: string, kind?: string | null): 'photo' | 'video' {
  if (kind === 'video' || kind === 'photo') return kind
  return /\.(mp4|webm|mov)$/i.test(key) ? 'video' : 'photo'
}

export function validateLossReportPayload(
  input: LossReportPayloadInput,
):
  | { valid: true; data: ValidatedLossReportPayload }
  | { valid: false; error: string } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { valid: false, error: 'Blocked by spam protection.' }
  }

  const media = Array.isArray(input.media)
    ? input.media
        .map((item) => {
          const key = trimOrNull(item?.key)
          if (!key || !LOSS_MEDIA_KEY.test(key)) return null
          return { key, kind: mediaKindFromKey(key, item.kind) }
        })
        .filter((item): item is ValidatedLossMedia => item !== null)
        .slice(0, 8)
    : []

  if (media.length === 0) {
    return { valid: false, error: 'Please add at least one photo or video.' }
  }

  const locationArea = trimOrNull(input.locationArea)
  const city = trimOrNull(input.city)
  const locationLandmark = trimOrNull(input.locationLandmark)
  const placeText = trimOrNull(input.placeText)
  const latitude = asCoordinate(input.latitude)
  const longitude = asCoordinate(input.longitude)
  const hasCoords = latitude != null && longitude != null
  const placeAudioKey = isLossAudioKey(input.placeAudioKey)
    ? input.placeAudioKey!.trim()
    : null
  if (!locationArea && !locationLandmark && !placeText && !hasCoords && !placeAudioKey) {
    return { valid: false, error: 'Please type or record where the animal was found.' }
  }

  const foundAtRaw = trimOrNull(input.foundAt)
  const whenAudioKey = isLossAudioKey(input.whenAudioKey)
    ? input.whenAudioKey!.trim()
    : null
  if (!foundAtRaw && !whenAudioKey) {
    return { valid: false, error: 'Please type or record when the animal was found.' }
  }

  const answers = {} as Record<LossQuestionId, ValidatedLossAnswer>
  for (const question of LOSS_REPORT_QUESTIONS) {
    const answer = input.answers?.[question.id]
    const text = trimOrNull(answer?.text)
    const audioKey = isLossAudioKey(answer?.audioKey) ? answer!.audioKey!.trim() : null
    if (!text && !audioKey) {
      return { valid: false, error: question.missingError }
    }
    answers[question.id] = { text, audioKey }
  }

  const reporterName = trimOrNull(input.reporterName)
  const reporterPhone = trimOrNull(input.reporterPhone)
  const reporterCnicDigits = (input.reporterCnic ?? '').replace(/\D/g, '')
  if (!reporterPhone || reporterPhone.replace(/\D/g, '').length < 10) {
    return { valid: false, error: 'Valid phone number is required.' }
  }
  if (!reporterName) {
    return { valid: false, error: 'Reporter name is required.' }
  }
  if (reporterCnicDigits.length !== 13) {
    return { valid: false, error: 'Valid 13-digit CNIC is required.' }
  }
  if (input.shareAcknowledged !== true) {
    return {
      valid: false,
      error: 'Please acknowledge that these details may be shared with vets and researchers.',
    }
  }

  return {
    valid: true,
    data: {
      city: city || 'Unspecified',
      locationArea: locationArea || placeText || (hasCoords ? 'Current location' : 'Shared by voice'),
      locationLandmark,
      latitude: hasCoords ? latitude : null,
      longitude: hasCoords ? longitude : null,
      placeText,
      foundAt: foundAtRaw,
      placeAudioKey,
      whenAudioKey,
      answers,
      reporterName,
      reporterPhone,
      reporterCnic: `${reporterCnicDigits.slice(0, 5)}-${reporterCnicDigits.slice(5, 12)}-${reporterCnicDigits.slice(12)}`,
      shareAcknowledged: true,
      media,
    },
  }
}

export function extensionForLossFile(file: { type?: string; name?: string }, fallback: string): string {
  const type = (file.type || '').toLowerCase()
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg'
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  if (type.includes('mp4') && type.startsWith('video')) return 'mp4'
  if (type.includes('quicktime')) return 'mov'
  if (type.includes('webm') && type.startsWith('video')) return 'webm'
  if (type.includes('webm')) return 'webm'
  if (type.includes('ogg')) return 'ogg'
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3'
  if (type.includes('mp4') || type.includes('m4a')) return 'm4a'
  const fromName = (file.name || '').split('.').pop()?.toLowerCase()
  if (fromName && /^[a-z0-9]{2,4}$/.test(fromName)) return fromName
  return fallback
}
