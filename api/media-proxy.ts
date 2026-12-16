import type { IncomingMessage, ServerResponse } from 'node:http'

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    if (host.endsWith('.r2.dev') || host.endsWith('.r2.cloudflarestorage.com')) {
      return true
    }
    const configuredBase = process.env.VITE_R2_PUBLIC_BASE_URL
    if (configuredBase) {
      const baseHost = new URL(configuredBase).hostname.toLowerCase()
      if (host === baseHost) return true
    }
    return false
  } catch {
    return false
  }
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[] | undefined> },
  res: ServerResponse,
) {
  const rawParam = req.query?.url
  const targetUrl = Array.isArray(rawParam) ? rawParam[0] : rawParam

  if (!targetUrl || !isAllowedMediaUrl(targetUrl)) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Invalid or disallowed media URL' }))
    return
  }

  try {
    const upstream = await fetch(targetUrl)
    if (!upstream.ok) {
      res.statusCode = upstream.status
      res.end('Upstream error')
      return
    }
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
    if (!contentType.startsWith('image/') && contentType !== 'application/pdf') {
      res.statusCode = 415
      res.end('Unsupported media type')
      return
    }
    const buf = Buffer.from(await upstream.arrayBuffer())
    res.statusCode = 200
    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.end(buf)
  } catch {
    res.statusCode = 502
    res.end('Failed to fetch media')
  }
}
