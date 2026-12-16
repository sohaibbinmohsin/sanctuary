/**
 * Parse `organizations.service_cities` from Postgres `text[]`, JSON string,
 * Postgres array literal (`{Lahore,"Rawalpindi"}`), or string[].
 */
export function parseServiceCities(raw: unknown): string[] {
  if (!raw) return []

  let items: unknown[] = []
  if (Array.isArray(raw)) {
    items = raw
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) items = parsed
      } catch {
        items = []
      }
    } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const inner = trimmed.slice(1, -1)
      if (inner.trim()) {
        items = inner.split(',').map((part) => part.trim().replace(/^"(.*)"$/, '$1'))
      }
    } else {
      items = trimmed.split(',')
    }
  }

  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') continue
    const clean = item.trim()
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}

export function serializeServiceCities(cities: string[]): string {
  return JSON.stringify(parseServiceCities(cities))
}
