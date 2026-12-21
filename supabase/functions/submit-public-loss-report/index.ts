import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import { consumeRateLimit } from '../_shared/rateLimit.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

const LOSS_MEDIA_KEY =
  /^public\/loss\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|mp4|webm|mov)$/i
const LOSS_AUDIO_KEY =
  /^public\/loss\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webm|ogg|mp3|m4a|mp4)$/i

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function trimOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function audioKey(value: unknown): string | null {
  const key = trimOrNull(value)
  return key && LOSS_AUDIO_KEY.test(key) ? key : null
}

function asCoordinate(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return value
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: 'Server configuration missing' }, 500)
    }

    const admin = createClient(supabaseUrl, serviceRoleKey)
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rl = await consumeRateLimit(admin, {
      bucketKey: `submit-public-loss-report:${ip}`,
      limit: 8,
      windowSeconds: 60,
    })
    if (!rl.allowed) {
      return json({ error: 'Too many submissions. Please wait a minute.' }, 429)
    }

    const body = (await req.json()) as Record<string, unknown>
    if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
      return json({ error: 'Blocked by spam protection.' }, 400)
    }

    const mediaInput = Array.isArray(body.media) ? body.media : []
    const media = mediaInput
      .map((item) => {
        if (!item || typeof item !== 'object') return null
        const row = item as { key?: unknown; kind?: unknown }
        const key = trimOrNull(row.key)
        if (!key || !LOSS_MEDIA_KEY.test(key)) return null
        const kind = row.kind === 'video' || /\.(mp4|webm|mov)$/i.test(key) ? 'video' : 'photo'
        return { key, kind }
      })
      .filter((item): item is { key: string; kind: 'photo' | 'video' } => item !== null)
      .slice(0, 8)

    if (media.length === 0) {
      return json({ error: 'Please add at least one photo or video.' }, 400)
    }

    const locationArea = trimOrNull(body.locationArea)
    const city = trimOrNull(body.city)
    const locationLandmark = trimOrNull(body.locationLandmark)
    const placeText = trimOrNull(body.placeText)
    const latitude = asCoordinate(body.latitude)
    const longitude = asCoordinate(body.longitude)
    const hasCoords = latitude != null && longitude != null
    const placeAudioKey = audioKey(body.placeAudioKey)
    if (!locationArea && !locationLandmark && !placeText && !hasCoords && !placeAudioKey) {
      return json({ error: 'Please type or record where the animal was found.' }, 400)
    }

    const foundAt = trimOrNull(body.foundAt)
    const whenAudioKey = audioKey(body.whenAudioKey)
    if (!foundAt && !whenAudioKey) {
      return json({ error: 'Please type or record when the animal was found.' }, 400)
    }

    const answers = (body.answers ?? {}) as Record<string, { text?: unknown; audioKey?: unknown }>
    const foodText = trimOrNull(answers.food?.text)
    const foodAudio = audioKey(answers.food?.audioKey)
    const medicineText = trimOrNull(answers.medicine?.text)
    const medicineAudio = audioKey(answers.medicine?.audioKey)
    const recentText = trimOrNull(answers.recentChange?.text)
    const recentAudio = audioKey(answers.recentChange?.audioKey)
    const otherText = trimOrNull(answers.otherAnimals?.text)
    const otherAudio = audioKey(answers.otherAnimals?.audioKey)

    if (!foodText && !foodAudio) {
      return json({ error: 'Please type or record an answer for what the animal ate.' }, 400)
    }
    if (!medicineText && !medicineAudio) {
      return json({ error: 'Please type or record an answer about recent medicine, dewormer, or vaccine.' }, 400)
    }
    if (!recentText && !recentAudio) {
      return json({ error: 'Please type or record an answer about new food, treat, water, or litter.' }, 400)
    }
    if (!otherText && !otherAudio) {
      return json({ error: 'Please type or record an answer about other animals nearby.' }, 400)
    }

    const reporterName = trimOrNull(body.reporterName)
    const reporterPhone = trimOrNull(body.reporterPhone)
    const cnicDigits = String(body.reporterCnic ?? '').replace(/\D/g, '')
    if (!reporterPhone || reporterPhone.replace(/\D/g, '').length < 10 || !reporterName || cnicDigits.length !== 13) {
      return json({ error: 'Valid phone, name, and 13-digit CNIC are required.' }, 400)
    }
    if (body.shareAcknowledged !== true) {
      return json(
        { error: 'Please acknowledge that these details may be shared with vets and researchers.' },
        400,
      )
    }

    let reportNumber = `LOSS-R${Math.floor(1000 + Math.random() * 9000)}`
    try {
      const { data, error: rpcErr } = await admin.rpc('next_loss_report_number')
      if (!rpcErr && typeof data === 'string' && data.trim()) {
        reportNumber = data.trim()
      }
    } catch {
      // Fall back to a random public number when the sequence RPC is unavailable.
    }

    const reportId = crypto.randomUUID()
    const now = new Date().toISOString()
    const formattedCnic = `${cnicDigits.slice(0, 5)}-${cnicDigits.slice(5, 12)}-${cnicDigits.slice(12)}`

    const { error: insertErr } = await admin.from('loss_reports').insert({
      id: reportId,
      report_number: reportNumber,
      city: city || 'Unspecified',
      location_area: locationArea || placeText || (hasCoords ? 'Current location' : 'Shared by voice'),
      location_landmark: locationLandmark,
      latitude: hasCoords ? latitude : null,
      longitude: hasCoords ? longitude : null,
      place_text: placeText,
      found_at: foundAt,
      place_audio_key: placeAudioKey,
      when_audio_key: whenAudioKey,
      food_text: foodText,
      food_audio_key: foodAudio,
      medicine_text: medicineText,
      medicine_audio_key: medicineAudio,
      recent_change_text: recentText,
      recent_change_audio_key: recentAudio,
      other_animals_text: otherText,
      other_animals_audio_key: otherAudio,
      reporter_name: reporterName,
      reporter_phone: reporterPhone,
      reporter_cnic: formattedCnic,
      share_acknowledged: true,
      created_at: now,
    })

    if (insertErr) {
      return json({ error: insertErr.message }, 500)
    }

    const { error: mediaErr } = await admin.from('loss_report_media').insert(
      media.map((item) => ({
        id: crypto.randomUUID(),
        report_id: reportId,
        r2_key: item.key,
        kind: item.kind,
        created_at: now,
      })),
    )
    if (mediaErr) {
      console.error('Failed to insert loss_report_media:', mediaErr)
    }

    return json({ id: reportId, reportNumber }, 201)
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Unexpected error' },
      500,
    )
  }
})
