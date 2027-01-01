import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import { consumeRateLimit } from '../_shared/rateLimit.ts'
import {
  PUBLIC_REPORT_MAX_VIDEOS,
  PUBLIC_REPORT_VIDEO_LIMIT_ERROR,
  inspectPublicReportMedia,
} from '../_shared/publicReportImage.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Server configuration missing' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const admin = createClient(supabaseUrl, serviceRoleKey)
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rl = await consumeRateLimit(admin, {
      bucketKey: `submit-public-report:${ip}`,
      limit: 10,
      windowSeconds: 60,
    })
    if (!rl.allowed) {
      return new Response(
        JSON.stringify({ error: 'Too many submissions. Please wait a minute.' }),
        {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const body = (await req.json()) as {
      honeypot?: string
      category?: string
      species?: string
      lifeStage?: string | null
      animalCount?: number
      groupBreakdown?: string | null
      chiefComplaint?: string
      city?: string
      locationArea?: string
      locationLandmark?: string | null
      latitude?: number | null
      longitude?: number | null
      reporterName?: string
      reporterPhone?: string
      reporterCnic?: string
      photoKeys?: string[]
    }

    if (body.honeypot && body.honeypot.trim().length > 0) {
      return new Response(JSON.stringify({ error: 'Blocked by spam protection.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const city = (body.city ?? '').trim()
    const locationArea = (body.locationArea ?? '').trim()
    const hasCoords = body.latitude != null && body.longitude != null
    const reporterName = (body.reporterName ?? '').trim()
    const reporterPhone = (body.reporterPhone ?? '').trim()
    const cnicDigits = (body.reporterCnic ?? '').replace(/\D/g, '')

    if (!city || (!locationArea && !hasCoords)) {
      return new Response(
        JSON.stringify({ error: 'City and location are required.' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }
    if (!reporterPhone || reporterPhone.replace(/\D/g, '').length < 10 || !reporterName || cnicDigits.length !== 13) {
      return new Response(
        JSON.stringify({ error: 'Valid phone, name, and 13-digit CNIC are required.' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const photoKeys = Array.isArray(body.photoKeys)
      ? body.photoKeys
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .slice(0, 5)
      : []

    const publicBase = (Deno.env.get('R2_PUBLIC_BASE_URL') ?? '').replace(/\/$/, '')
    let videoCount = 0
    for (const photoKey of photoKeys) {
      const inspected = await inspectPublicReportMedia(photoKey, publicBase)
      if (!inspected.ok) {
        return new Response(
          JSON.stringify({ error: inspected.error }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      }
      if (inspected.kind === 'video') {
        videoCount += 1
        if (videoCount > PUBLIC_REPORT_MAX_VIDEOS) {
          return new Response(
            JSON.stringify({ error: PUBLIC_REPORT_VIDEO_LIMIT_ERROR }),
            {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            },
          )
        }
      }
    }

    const formattedCnic = `${cnicDigits.slice(0, 5)}-${cnicDigits.slice(5, 12)}-${cnicDigits.slice(12)}`
    const category = body.category === 'cruelty' ? 'cruelty' : 'emergency'
    const species = (body.species ?? '').trim() || 'Unspecified'
    const chiefComplaint =
      (body.chiefComplaint ?? '').trim() ||
      (category === 'cruelty'
        ? 'Animal cruelty report with visual evidence'
        : 'Sick or injured animal report with visual evidence')

    let seqReportNumber: string | null = null
    try {
      const { data, error: rpcErr } = await admin.rpc('next_public_report_number')
      if (!rpcErr && typeof data === 'string') {
        seqReportNumber = data
      }
    } catch {
      seqReportNumber = null
    }

    const reportNumber =
      seqReportNumber && seqReportNumber.trim()
        ? seqReportNumber.trim()
        : `PUB-R${Math.floor(1000 + Math.random() * 9000)}`

    const now = new Date().toISOString()
    const reportId = crypto.randomUUID()

    const { error: insertErr } = await admin.from('rescue_reports').insert({
      id: reportId,
      org_id: null,
      is_public_broadcast: true,
      is_public_trackable: true,
      report_number: reportNumber,
      category,
      species,
      life_stage:
        body.lifeStage === 'adult' || body.lifeStage === 'child'
          ? body.lifeStage
          : null,
      animal_count:
        typeof body.animalCount === 'number' && body.animalCount > 0
          ? Math.min(99, Math.floor(body.animalCount))
          : 1,
      group_breakdown: body.groupBreakdown?.trim() || null,
      chief_complaint: chiefComplaint,
      status: 'logged',
      city,
      location_area: locationArea || 'Current location',
      location_landmark: body.locationLandmark?.trim() || null,
      latitude: hasCoords ? Number(body.latitude) : null,
      longitude: hasCoords ? Number(body.longitude) : null,
      reporter_name: reporterName,
      reporter_phone: reporterPhone,
      reporter_cnic: formattedCnic,
      intake_source: 'public_form',
      stage_logged_at: now,
      created_at: now,
      updated_at: now,
    })

    if (insertErr) {
      return new Response(JSON.stringify({ error: insertErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (photoKeys.length > 0) {
      const { error: photoInsertErr } = await admin.from('report_photos').insert(
        photoKeys.map((r2Key) => ({
          id: crypto.randomUUID(),
          org_id: null,
          report_id: reportId,
          r2_key: r2Key,
          local_only: false,
          upload_state: 'uploaded',
          created_at: now,
        })),
      )
      if (photoInsertErr) {
        console.error('Failed to insert public report_photos:', photoInsertErr)
      }
    }

    return new Response(
      JSON.stringify({ id: reportId, reportNumber }),
      {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unexpected error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  }
})
