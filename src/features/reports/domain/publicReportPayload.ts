export type PublicReportPayloadInput = {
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

export type ValidatedPublicReportPayload = {
  category: 'emergency' | 'cruelty'
  species: string
  lifeStage: 'adult' | 'child' | null
  animalCount: number
  groupBreakdown: string | null
  chiefComplaint: string
  city: string
  locationArea: string
  locationLandmark: string | null
  latitude: number | null
  longitude: number | null
  reporterName: string
  reporterPhone: string
  reporterCnic: string
  photoKeys: string[]
}

export function validatePublicReportPayload(
  input: PublicReportPayloadInput,
):
  | { valid: true; data: ValidatedPublicReportPayload }
  | { valid: false; error: string } {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { valid: false, error: 'Blocked by spam protection.' }
  }

  const city = (input.city ?? '').trim()
  if (!city) {
    return { valid: false, error: 'City is required.' }
  }

  const locationArea = (input.locationArea ?? '').trim()
  const hasCoords = input.latitude != null && input.longitude != null
  if (!locationArea && !hasCoords) {
    return { valid: false, error: 'Location area or GPS coordinates are required.' }
  }

  const reporterName = (input.reporterName ?? '').trim()
  const reporterPhone = (input.reporterPhone ?? '').trim()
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

  const formattedCnic = `${reporterCnicDigits.slice(0, 5)}-${reporterCnicDigits.slice(5, 12)}-${reporterCnicDigits.slice(12)}`
  const category = input.category === 'cruelty' ? 'cruelty' : 'emergency'
  const species = (input.species ?? '').trim() || 'Rescue Animal'
  const chiefComplaint =
    (input.chiefComplaint ?? '').trim() ||
    (category === 'cruelty'
      ? 'Animal cruelty report with visual evidence'
      : 'Sick or injured animal report with visual evidence')

  const photoKeys = Array.isArray(input.photoKeys)
    ? input.photoKeys
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .slice(0, 5)
    : []

  return {
    valid: true,
    data: {
      category,
      species,
      lifeStage:
        input.lifeStage === 'adult' || input.lifeStage === 'child'
          ? input.lifeStage
          : null,
      animalCount:
        typeof input.animalCount === 'number' && input.animalCount > 0
          ? Math.min(99, Math.floor(input.animalCount))
          : 1,
      groupBreakdown: input.groupBreakdown?.trim() || null,
      chiefComplaint,
      city,
      locationArea: locationArea || 'Current location',
      locationLandmark: input.locationLandmark?.trim() || null,
      latitude: hasCoords ? Number(input.latitude) : null,
      longitude: hasCoords ? Number(input.longitude) : null,
      reporterName,
      reporterPhone,
      reporterCnic: formattedCnic,
      photoKeys,
    },
  }
}
