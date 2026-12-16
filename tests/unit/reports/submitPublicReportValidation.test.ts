import { describe, it, expect } from 'vitest'
import { validatePublicReportPayload } from '@/features/reports/domain/publicReportPayload'

describe('publicReportPayload validation', () => {
  it('rejects honeypot submissions and missing required fields', () => {
    expect(
      validatePublicReportPayload({
        honeypot: 'bot-spam',
        category: 'emergency',
        species: 'Dog',
        chiefComplaint: 'Injured',
        city: 'Lahore',
        locationArea: 'Gulberg',
        reporterName: 'Usman',
        reporterPhone: '0300 1234567',
        reporterCnic: '42101-1234567-1',
      }),
    ).toEqual({ valid: false, error: 'Blocked by spam protection.' })

    expect(
      validatePublicReportPayload({
        category: 'emergency',
        species: 'Dog',
        chiefComplaint: 'Injured',
        city: '',
        locationArea: 'Gulberg',
        reporterName: 'Usman',
        reporterPhone: '0300 1234567',
        reporterCnic: '42101-1234567-1',
      }),
    ).toEqual({ valid: false, error: 'City is required.' })

    expect(
      validatePublicReportPayload({
        category: 'emergency',
        species: 'Dog',
        chiefComplaint: 'Injured',
        city: 'Lahore',
        locationArea: '',
        reporterName: 'Usman',
        reporterPhone: '0300 1234567',
        reporterCnic: '42101-1234567-1',
      }),
    ).toEqual({ valid: false, error: 'Location area or GPS coordinates are required.' })
  })

  it('normalizes valid payloads cleanly', () => {
    const res = validatePublicReportPayload({
      category: 'sick_injured',
      species: 'Dog',
      chiefComplaint: 'Hit by car',
      city: '  lahore ',
      locationArea: 'Gulberg III',
      reporterName: 'Usman Ali',
      reporterPhone: '03001234567',
      reporterCnic: '4210112345671',
      photoKeys: ['https://cdn.example.com/public/reports/1/a.jpg'],
    })
    expect(res.valid).toBe(true)
    if (res.valid) {
      expect(res.data.city).toBe('lahore')
      expect(res.data.category).toBe('emergency')
      expect(res.data.photoKeys).toHaveLength(1)
    }
  })
})
