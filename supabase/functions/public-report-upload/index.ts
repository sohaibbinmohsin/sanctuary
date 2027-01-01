// Deno Supabase Edge Function — public signed R2 PUT URLs for anonymous rescue reports
// Scoped strictly to `public/reports/<uuid>/<uuid>.(jpg|mp4|webm|mov)` and rate-limited by IP.
// Secrets: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_ENDPOINT, R2_PUBLIC_BASE_URL,
//          SUPABASE_SERVICE_ROLE_KEY (rate-limit bucket)
// Config: [functions.public-report-upload] verify_jwt = false

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import { consumeRateLimit } from '../_shared/rateLimit.ts'
import {
  PUBLIC_REPORT_MAX_VIDEO_BYTES,
  PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR,
  PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR,
  inspectPublicReportMedia,
  isAllowedPublicReportMedia,
  isAllowedPublicReportVideoContentType,
  publicReportKeyExtension,
  publicReportObjectKeyPattern,
} from '../_shared/publicReportImage.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

async function hmacSha256(
  key: BufferSource,
  message: string,
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message))
}

async function getSignatureKey(
  secret: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(
    new TextEncoder().encode('AWS4' + secret),
    dateStamp,
  )
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  return hmacSha256(kService, 'aws4_request')
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(message),
  )
  return toHex(digest)
}

function normalizeEndpoint(raw: string): string {
  const trimmed = raw.trim().replace(/\/$/, '')
  try {
    return new URL(trimmed).origin
  } catch {
    return trimmed
  }
}

async function signedR2PutUrl(opts: {
  key: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  endpoint: string
}): Promise<string> {
  const region = 'auto'
  const service = 's3'
  const host = new URL(opts.endpoint).host
  const now = new Date()
  const amzDate =
    now.toISOString().replace(/[:-]|\.\d{3}/g, '').slice(0, 15) + 'Z'
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
  const expires = 300
  const signedHeaders = 'host'
  const canonicalUri = `/${opts.bucket}/${opts.key
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`

  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${opts.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': signedHeaders,
  })

  const canonicalQuerystring = [...query.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuerystring,
    `host:${host}\n`,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSignatureKey(
    opts.secretAccessKey,
    dateStamp,
    region,
    service,
  )
  const signature = toHex(await hmacSha256(signingKey, stringToSign))
  return `${opts.endpoint}${canonicalUri}?${canonicalQuerystring}&X-Amz-Signature=${signature}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method === 'PUT') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const rawBody = (await req.json()) as {
      key?: string
      contentType?: string
      contentLength?: number
      action?: string
    }
    const publicKey = rawBody.key?.replace(/^\/+/, '') ?? ''
    if (!publicReportObjectKeyPattern.test(publicKey)) {
      return new Response(JSON.stringify({ error: 'Invalid public report key' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const extension = publicReportKeyExtension(publicKey)

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (supabaseUrl && serviceRoleKey) {
      const admin = createClient(supabaseUrl, serviceRoleKey)
      const ip =
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
      const rl = await consumeRateLimit(admin, {
        bucketKey: `r2-public:${ip}`,
        limit: 20,
        windowSeconds: 60,
      })
      if (!rl.allowed) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    if (rawBody.action === 'validate') {
      const publicBase = (Deno.env.get('R2_PUBLIC_BASE_URL') ?? '').replace(/\/$/, '')
      const inspected = await inspectPublicReportMedia(publicKey, publicBase)
      if (!inspected.ok) {
        return new Response(JSON.stringify({ error: inspected.error }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (extension === 'jpg' && inspected.kind !== 'image') {
        return new Response(JSON.stringify({ error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (extension !== 'jpg' && inspected.kind !== 'video') {
        return new Response(JSON.stringify({ error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ ok: true, kind: inspected.kind }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!isAllowedPublicReportMedia(rawBody.contentType, extension)) {
      return new Response(
        JSON.stringify({ error: PUBLIC_REPORT_UNSUPPORTED_MEDIA_ERROR }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }
    if (
      isAllowedPublicReportVideoContentType(rawBody.contentType) &&
      (typeof rawBody.contentLength !== 'number' ||
        rawBody.contentLength > PUBLIC_REPORT_MAX_VIDEO_BYTES)
    ) {
      return new Response(JSON.stringify({ error: PUBLIC_REPORT_VIDEO_TOO_LARGE_ERROR }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID') ?? ''
    const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY') ?? ''
    const bucket = Deno.env.get('R2_BUCKET') ?? ''
    const endpoint = normalizeEndpoint(Deno.env.get('R2_ENDPOINT') ?? '')
    const publicBase = (Deno.env.get('R2_PUBLIC_BASE_URL') ?? '').replace(
      /\/$/,
      '',
    )

    if (!accessKeyId || !secretAccessKey || !bucket || !endpoint) {
      const reqUrl = new URL(req.url)
      reqUrl.search = `?mock=upload&key=${encodeURIComponent(publicKey)}`
      return new Response(
        JSON.stringify({ uploadUrl: reqUrl.toString(), publicUrl: publicKey }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const uploadUrl = await signedR2PutUrl({
      key: publicKey,
      accessKeyId,
      secretAccessKey,
      bucket,
      endpoint,
    })
    const publicUrl = publicBase ? `${publicBase}/${publicKey}` : publicKey
    return new Response(JSON.stringify({ uploadUrl, publicUrl }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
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
