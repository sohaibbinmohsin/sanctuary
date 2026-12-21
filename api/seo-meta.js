import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Set to true on Jan 1 via the scheduled indexing PR so /report is indexed by Google.
// /report/track/* always remains noindex so individual rescue cases stay out of search results.
const ALLOW_REPORT_INDEXING = false

const ORIGIN = 'https://sanctuary.themohsinproject.org'

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function replaceMeta(html, attrName, attrValue, content) {
  const safe = escapeHtml(content)
  const re = new RegExp(
    `<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i',
  )
  const tag = `<meta ${attrName}="${attrValue}" content="${safe}" />`
  if (re.test(html)) {
    return html.replace(re, tag)
  }
  return html.replace('</head>', `  ${tag}\n  </head>`)
}

function replaceTitle(html, title) {
  const safe = escapeHtml(title)
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safe}</title>`)
  }
  return html.replace('</head>', `  <title>${safe}</title>\n  </head>`)
}

function replaceCanonical(html, url) {
  const safe = escapeHtml(url)
  const re = /<link\s+[^>]*rel=["']canonical["'][^>]*>/i
  const tag = `<link rel="canonical" href="${safe}" />`
  if (re.test(html)) {
    return html.replace(re, tag)
  }
  return html.replace('</head>', `  ${tag}\n  </head>`)
}

export default async function handler(req, res) {
  const route = typeof req.query?.route === 'string' ? req.query.route : 'report'
  const rawCase = typeof req.query?.case === 'string' ? req.query.case.trim() : ''

  const isTrack = route === 'track'
  const isLoss = route === 'loss'
  const caseId = rawCase ? rawCase.replace(/[^a-zA-Z0-9_-]/g, '') : ''

  const title = isLoss
    ? "Sanctuary | We're sorry for your loss"
    : isTrack
      ? `Sanctuary | Track Rescue Case #${caseId || '...'}`
      : 'Sanctuary | Report an Animal in Distress'
  const description = isLoss
    ? 'A private place to share what happened after an animal has died. Staff use these notes to understand patterns and care for other animals.'
    : isTrack
      ? `Live dispatch and rescue tracking for Case #${caseId || '...'}. Real-time updates from field teams.`
      : 'Emergency animal rescue reporting network. Log an injured, sick, or distressed animal with photos and location for rapid responder dispatch.'
  const canonicalUrl = isLoss
    ? `${ORIGIN}/report/loss`
    : isTrack
      ? `${ORIGIN}/report/track/${caseId}`
      : `${ORIGIN}/report`
  const ogImage = isLoss
    ? `${ORIGIN}/og-loss.jpg`
    : isTrack
      ? `${ORIGIN}/og-track.jpg`
      : `${ORIGIN}/og-report.jpg`
  const robotsValue =
    !isTrack && !isLoss && ALLOW_REPORT_INDEXING ? 'index, follow' : 'noindex, nofollow'

  let html = ''
  try {
    html = readFileSync(join(process.cwd(), 'dist', 'index.html'), 'utf8')
  } catch {
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const host = req.headers.host || 'sanctuary.themohsinproject.org'
    const upstream = await fetch(`${proto}://${host}/index.html`)
    html = await upstream.text()
  }

  html = replaceTitle(html, title)
  html = replaceCanonical(html, canonicalUrl)
  html = replaceMeta(html, 'name', 'robots', robotsValue)
  html = replaceMeta(html, 'name', 'description', description)
  html = replaceMeta(html, 'property', 'og:type', 'website')
  html = replaceMeta(html, 'property', 'og:url', canonicalUrl)
  html = replaceMeta(html, 'property', 'og:title', title)
  html = replaceMeta(html, 'property', 'og:description', description)
  html = replaceMeta(html, 'property', 'og:image', ogImage)
  html = replaceMeta(html, 'name', 'twitter:card', 'summary_large_image')
  html = replaceMeta(html, 'name', 'twitter:title', title)
  html = replaceMeta(html, 'name', 'twitter:description', description)
  html = replaceMeta(html, 'name', 'twitter:image', ogImage)

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('X-Robots-Tag', robotsValue)
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600')
  res.status(200).send(html)
}
