import { publicPhotoUrl } from '@/shared/lib/r2/upload'

export interface RescuingPartner {
  id: string
  name: string
  shortName: string
  initials?: string
  tag: string
  region: string
  logoUrl?: string
  fallbackLogoUrl?: string
  socialUrl?: string
  facebookUrl?: string
  instagramUrl?: string
  websiteUrl?: string
  description: string
  isGovernmentOrInstitutional?: boolean
}

export const KNOWN_RESCUE_PARTNERS: Record<string, RescuingPartner> = {
  parc: {
    id: 'parc',
    name: 'Police Animal Rescue Center',
    shortName: 'PARC Punjab Police',
    tag: 'Enforcement & Rescue',
    region: 'Lahore · Multan · Rawalpindi',
    logoUrl: '/partners/partner-parc.png',
    socialUrl: 'https://www.instagram.com/parcpoliceanimalrescuecentre/',
    isGovernmentOrInstitutional: true,
    description:
      'Pioneering state-backed 24/7 rescue unit handling anti-cruelty enforcement, rapid veterinary dispatch, and emergency trauma triage.',
  },
  tosc: {
    id: 'tosc',
    name: 'Tales of Second Chances',
    shortName: 'TOSC Sanctuary',
    tag: 'Sanctuary & Shelter',
    region: 'Karachi',
    logoUrl: '/partners/partner-tales-of-second-chances.png',
    socialUrl: 'https://www.instagram.com/madeehakhatri/',
    description:
      'Animal sanctuary caring for 300+ rescued animals with medical triage, clinical care, and lifetime shelter.',
  },
  chiragh: {
    id: 'chiragh',
    name: 'Chiragh Ghar Animal Rehab',
    shortName: 'Chiragh Ghar',
    tag: 'Rehabilitation & Shelter',
    region: 'Lahore',
    logoUrl: '/partners/partner-chiragh-ghar.png',
    socialUrl: 'https://www.instagram.com/chiraghgharanimalrehab/',
    description:
      'Rehabilitation centre in Lahore providing medical care for rescued animals with partner veterinary clinics.',
  },
  whiskers: {
    id: 'whiskers',
    name: 'Whiskers FCCU',
    shortName: 'Whiskers FCCU',
    tag: 'Campus Rescue',
    region: 'Lahore',
    logoUrl: '/partners/partner-whiskers-fccu.png',
    socialUrl: 'https://www.instagram.com/whiskers.fccu/',
    description:
      'Collegiate rescue managing TNR programs, injury recovery, active feeding routes, and adoption placements.',
  },
  nsac: {
    id: 'nsac',
    name: 'NUST Stray Animals Club',
    shortName: 'NSAC',
    tag: 'Campus Rescue',
    region: 'Islamabad',
    logoUrl: '/partners/partner-nsac.png',
    socialUrl: 'https://www.instagram.com/nsac_nust/',
    description:
      'Student-run university welfare club conducting rescue triage and campus health maintenance.',
  },
  aws: {
    id: 'aws',
    name: 'Animal Welfare Society LUMS',
    shortName: 'AWS LUMS',
    tag: 'Campus Rescue',
    region: 'Lahore',
    logoUrl: '/partners/partner-aws-lums.png',
    socialUrl: 'https://www.instagram.com/aws_lums/',
    description:
      'Student-led campus welfare society managing veterinary vaccination drives and emergency foster care.',
  },
  gaza: {
    id: 'gaza',
    name: 'Gaza Animal Rescues',
    shortName: 'Gaza Animal Rescues',
    tag: 'Crisis Relief',
    region: 'Gaza',
    logoUrl: '/partners/partner-gaza-animal-rescues.png',
    socialUrl: 'https://www.instagram.com/gazaanimalrescues/',
    description:
      'Direct emergency relief, feeding, and medical treatment for animals in severe crisis conditions.',
  },
}

/**
 * Strips alphabetic prefixes (e.g. SANCTUARY-R, R, PARC-) and extracts
 * only the digits for clean display as a heading (e.g. "101").
 */
export function extractCaseNumber(raw?: string | null): string {
  if (!raw) return ''
  const digits = raw.replace(/\D+/g, '')
  return digits || raw
}

function findMatchingKnownPartner(
  orgName: string,
  orgInitials: string,
  orgId: string,
  reportNumber: string,
  assigned: string,
): RescuingPartner | null {
  const nameLower = orgName.toLowerCase()
  const initUpper = orgInitials.toUpperCase()
  const idLower = orgId.toLowerCase()
  const numLower = reportNumber.toLowerCase()
  const assignedLower = assigned.toLowerCase()

  if (
    nameLower.includes('police animal rescue') ||
    initUpper === 'PARC' ||
    idLower.includes('parc') ||
    numLower.includes('parc') ||
    assignedLower.includes('parc')
  ) {
    return KNOWN_RESCUE_PARTNERS.parc
  }
  if (
    nameLower.includes('tales of second chances') ||
    initUpper === 'TOSC' ||
    idLower.includes('tosc') ||
    numLower.includes('tosc') ||
    assignedLower.includes('tosc')
  ) {
    return KNOWN_RESCUE_PARTNERS.tosc
  }
  if (
    nameLower.includes('chiragh ghar') ||
    initUpper === 'CGAR' ||
    idLower.includes('chiragh') ||
    assignedLower.includes('chiragh')
  ) {
    return KNOWN_RESCUE_PARTNERS.chiragh
  }
  if (
    nameLower.includes('whiskers') ||
    initUpper === 'FAW' ||
    initUpper === 'FCCU' ||
    idLower.includes('whiskers') ||
    assignedLower.includes('whiskers')
  ) {
    return KNOWN_RESCUE_PARTNERS.whiskers
  }
  if (
    nameLower.includes('nust stray') ||
    initUpper === 'NSAC' ||
    idLower.includes('nsac') ||
    assignedLower.includes('nsac')
  ) {
    return KNOWN_RESCUE_PARTNERS.nsac
  }
  if (
    nameLower.includes('animal welfare society') ||
    initUpper.startsWith('AWS') ||
    idLower.includes('aws') ||
    assignedLower.includes('aws')
  ) {
    return KNOWN_RESCUE_PARTNERS.aws
  }
  if (
    nameLower.includes('gaza animal') ||
    initUpper.startsWith('GAR') ||
    idLower.includes('gaza') ||
    assignedLower.includes('gaza')
  ) {
    return KNOWN_RESCUE_PARTNERS.gaza
  }

  return null
}

/**
 * Resolves the attending organization for a tracked rescue report using
 * the organization record returned by get_public_report_by_number (falling back
 * to matching known partner metadata only for that specific org, never forcing PARC).
 */
export function resolveRescuingPartner(report?: Record<string, any> | null): RescuingPartner | null {
  if (!report) return null

  const orgId = String(report.org_id || '').trim()
  const orgName = String(report.org_name || '').trim()
  const orgInitials = String(report.org_initials || '').trim()
  const reportNumber = String(report.report_number || '').trim()
  const assigned = String(report.assigned_partner_id || report.rescuing_org || '').trim()

  const knownMatch = findMatchingKnownPartner(
    orgName,
    orgInitials,
    orgId,
    reportNumber,
    assigned,
  )

  if (!orgId && !orgName && !knownMatch) {
    return null
  }

  const displayName = orgName || knownMatch?.name || ''
  if (!displayName) return null

  const remoteLogo = publicPhotoUrl(report.org_logo_r2_key) || undefined
  const knownLogo = knownMatch?.logoUrl || undefined
  const resolvedLogo = remoteLogo || knownLogo
  const fallbackLogoUrl =
    remoteLogo && knownLogo && knownLogo !== remoteLogo ? knownLogo : undefined

  const cities = Array.isArray(report.org_service_cities)
    ? report.org_service_cities.filter((c: unknown): c is string => typeof c === 'string' && c.trim().length > 0)
    : []
  const region =
    cities.length > 0
      ? cities.join(' · ')
      : String(report.city || '').trim() || knownMatch?.region || ''

  const description =
    String(report.org_description || '').trim() || knownMatch?.description || ''
  const facebookUrl =
    String(report.org_facebook_url || '').trim() || knownMatch?.facebookUrl || undefined
  const instagramUrl =
    String(report.org_instagram_url || '').trim() ||
    knownMatch?.instagramUrl ||
    knownMatch?.socialUrl ||
    undefined
  const websiteUrl =
    String(report.org_website_url || '').trim() || knownMatch?.websiteUrl || undefined
  const socialUrl = instagramUrl || facebookUrl || websiteUrl

  const fallbackInitials =
    orgInitials ||
    displayName
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 3)
      .toUpperCase() ||
    '?'

  return {
    id: orgId || knownMatch?.id || 'org',
    name: displayName,
    shortName: knownMatch?.shortName || orgInitials || displayName,
    initials: fallbackInitials,
    tag: knownMatch?.tag || 'Rescue Partner',
    region,
    logoUrl: resolvedLogo,
    fallbackLogoUrl,
    socialUrl,
    facebookUrl,
    instagramUrl,
    websiteUrl,
    description,
    isGovernmentOrInstitutional: knownMatch?.isGovernmentOrInstitutional,
  }
}

export interface TrackingNotice {
  type: 'fresh' | 'queued' | 'extended' | 'active' | 'resolved'
  headline: string
  body: string
  subtext?: string
  advocacyNote?: string
}

/**
 * Generates transparent status guidance, thanking the reporter, contextualizing
 * resource limits without charity/donation buzzwords, and emphasizing legal advocacy value.
 */
export function getTrackingNotice(report?: Record<string, any> | null): TrackingNotice {
  if (!report) {
    return {
      type: 'fresh',
      headline: 'Report under review',
      body: 'Your report is being reviewed across the rescue network.',
    }
  }

  const status = String(report.status || 'logged').toLowerCase()
  const isResolved =
    status === 'resolved' ||
    status === 'completed' ||
    status === 'admitted_shelter' ||
    status === 'spot_released'

  if (isResolved) {
    return {
      type: 'resolved',
      headline: 'Rescue case completed',
      body: 'This rescue report has been attended and resolved by the responding unit. Thank you for being the eyes and voice that made this intervention possible.',
      advocacyNote:
        'Case records and clinical outcomes are preserved as verified evidence for animal protection legal archives and municipal reform.',
    }
  }

  if (status === 'dispatched' && String(report.transport_type || '').toLowerCase() === 'reporter') {
    return {
      type: 'active',
      headline: 'Reporter arranging transport',
      body: 'You are arranging transport to bring this animal to the rescue center. Thank you for stepping up to help.',
      subtext: 'Please keep your phone accessible and let the rescue team know once you are on your way.',
    }
  }

  if (status === 'dispatched' || status === 'attended') {
    return {
      type: 'active',
      headline: 'Rescue team mobilized',
      body: 'A rescue team is actively on the move or attending to this animal in the field. Thank you for taking action and staying connected.',
      subtext: 'Please keep your phone accessible in case the field team requires precise location guidance.',
    }
  }

  if (status === 'accepted') {
    return {
      type: 'active',
      headline: 'Case accepted by rescue team',
      body: 'A responding rescue unit has claimed this case and is coordinating vehicle dispatch based on emergency triage priority.',
      subtext: 'Thank you for your patience while the team prepares transport and clinical intake arrangements.',
    }
  }

  // Otherwise, case is in 'logged' status
  const loggedTime = new Date(report.stage_logged_at || report.created_at || Date.now()).getTime()
  const now = Date.now()
  const elapsedHours = isNaN(loggedTime) ? 0 : Math.max(0, (now - loggedTime) / (1000 * 60 * 60))

  if (elapsedHours < 2) {
    return {
      type: 'fresh',
      headline: 'Thank you for reporting this emergency',
      body: 'Your case is logged across the rescue network and responders are reviewing details. Please note that rescue teams and public institutions operate with limited vehicles and emergency capacity, prioritizing critical, life-threatening cases first.',
      subtext:
        'If the animal is in immediate traffic danger, offering water or keeping a watchful eye from a safe distance helps safeguard them while responders coordinate.',
    }
  }

  if (elapsedHours < 12) {
    return {
      type: 'queued',
      headline: 'Thank you for your continued patience',
      body: 'Your case remains active in the network dispatch queue. Responders operate under high daily case volumes and strict vehicle constraints. If you can safely offer the animal clean water, shade, or temporary containment nearby, that provides immediate relief while field teams mobilize.',
      subtext: 'Response times depend on vehicle availability and trauma severity triage across the city.',
    }
  }

  // Extended delay (> 12 hours)
  return {
    type: 'extended',
    headline: 'Still awaiting an available rescue unit',
    body: 'Across Pakistan, response units and institutional shelters face severe vehicle and facility shortages, and not every case can be reached immediately.',
    subtext:
      'If you can safely assist with transport to a nearby veterinary clinic or temporary foster care, that can directly save this animal.',
    advocacyNote:
      'Your report is already making a difference: Every logged case provides documented ground data to our partner animal rights lawyers and policy advocates advocating for stronger animal protection legislation, municipal rescue infrastructure, and public funding.',
  }
}
