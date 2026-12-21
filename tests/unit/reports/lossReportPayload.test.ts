import { describe, it, expect } from 'vitest'
import {
  LOSS_REPORT_QUESTIONS,
  validateLossReportPayload,
} from '@/features/reports/domain/lossReportPayload'

const validAnswers = {
  food: { text: 'Homemade rice and chicken', audioKey: null },
  medicine: { text: 'Dewormer last week', audioKey: null },
  recentChange: { text: 'New litter on Monday', audioKey: null },
  otherAnimals: { text: 'No other animals are sick', audioKey: null },
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    city: 'Karachi',
    locationArea: 'Clifton',
    foundAt: '2026-12-20T09:30',
    placeAudioKey: null,
    whenAudioKey: null,
    answers: validAnswers,
    reporterName: 'Amina Khan',
    reporterPhone: '0300 1234567',
    reporterCnic: '42101-1234567-1',
    shareAcknowledged: true,
    media: [{ key: 'public/loss/11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.jpg', kind: 'photo' }],
    ...overrides,
  }
}

describe('loss report questions', () => {
  it('asks at most four short questions covering food, medicine, recent changes, and nearby animals', () => {
    expect(LOSS_REPORT_QUESTIONS).toHaveLength(4)
    expect(LOSS_REPORT_QUESTIONS.map((q) => q.id)).toEqual([
      'food',
      'medicine',
      'recentChange',
      'otherAnimals',
    ])
    expect(LOSS_REPORT_QUESTIONS[0]?.prompt.toLowerCase()).toMatch(/eat|food|brand|homemade/)
    expect(LOSS_REPORT_QUESTIONS[1]?.prompt.toLowerCase()).toMatch(/medicine|dewormer|vaccine/)
    expect(LOSS_REPORT_QUESTIONS[2]?.prompt.toLowerCase()).toMatch(/food|treat|water|litter/)
    expect(LOSS_REPORT_QUESTIONS[3]?.prompt.toLowerCase()).toMatch(/sick|dead|died/)
  })
})

describe('validateLossReportPayload', () => {
  it('rejects honeypot submissions', () => {
    expect(validateLossReportPayload(validPayload({ honeypot: 'bot' }))).toEqual({
      valid: false,
      error: 'Blocked by spam protection.',
    })
  })

  it('requires at least one photo or video', () => {
    expect(validateLossReportPayload(validPayload({ media: [] }))).toEqual({
      valid: false,
      error: 'Please add at least one photo or video.',
    })
  })

  it('keeps landmark and coordinates when they are provided', () => {
    const result = validateLossReportPayload(
      validPayload({
        locationLandmark: 'Opposite the bakery',
        latitude: 24.8138,
        longitude: 67.03,
      }),
    )
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.data.locationLandmark).toBe('Opposite the bakery')
      expect(result.data.latitude).toBe(24.8138)
      expect(result.data.longitude).toBe(67.03)
    }
  })

  it('accepts a typed or audio answer for place and when', () => {
    expect(
      validateLossReportPayload(
        validPayload({
          locationArea: '',
          city: '',
          foundAt: '',
          placeAudioKey: 'public/loss/11111111-1111-1111-1111-111111111111/33333333-3333-3333-3333-333333333333.webm',
          whenAudioKey: 'public/loss/11111111-1111-1111-1111-111111111111/44444444-4444-4444-4444-444444444444.webm',
        }),
      ).valid,
    ).toBe(true)
  })

  it('requires each of the four questions to be typed or answered with audio', () => {
    expect(
      validateLossReportPayload(
        validPayload({
          answers: {
            ...validAnswers,
            food: { text: '', audioKey: null },
          },
        }),
      ),
    ).toEqual({
      valid: false,
      error: 'Please type or record an answer for what the animal ate.',
    })

    expect(
      validateLossReportPayload(
        validPayload({
          answers: {
            ...validAnswers,
            food: {
              text: '',
              audioKey:
                'public/loss/11111111-1111-1111-1111-111111111111/55555555-5555-5555-5555-555555555555.webm',
            },
          },
        }),
      ).valid,
    ).toBe(true)
  })

  it('requires acknowledgement that details may be shared with vets and researchers', () => {
    expect(validateLossReportPayload(validPayload({ shareAcknowledged: false }))).toEqual({
      valid: false,
      error: 'Please acknowledge that these details may be shared with vets and researchers.',
    })
  })

  it('keeps reporter contact required and formatted', () => {
    const result = validateLossReportPayload(validPayload())
    expect(result.valid).toBe(true)
    if (result.valid) {
      expect(result.data.reporterCnic).toBe('42101-1234567-1')
      expect(result.data.media).toHaveLength(1)
    }
  })
})
