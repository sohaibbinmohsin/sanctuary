import { describe, it, expect } from 'vitest'
import { toPublicLossReportView } from '@/features/reports/domain/lossReportPrivacy'

describe('toPublicLossReportView', () => {
  it('omits reporter contact and raw audio from the public view', () => {
    const view = toPublicLossReportView({
      report_number: 'LOSS-R101',
      created_at: '2026-12-21T10:00:00.000Z',
      city: 'Karachi',
      location_area: 'Clifton',
      found_at: '2026-12-20T09:30:00.000Z',
      reporter_name: 'Amina Khan',
      reporter_phone: '03001234567',
      reporter_cnic: '42101-1234567-1',
      place_audio_key: 'public/loss/a/place.webm',
      when_audio_key: 'public/loss/a/when.webm',
      food_audio_key: 'public/loss/a/food.webm',
      medicine_audio_key: null,
      recent_change_audio_key: null,
      other_animals_audio_key: null,
      food_text: 'Homemade',
      medicine_text: 'None',
      recent_change_text: 'New litter',
      other_animals_text: 'No',
    })

    expect(view.reportNumber).toBe('LOSS-R101')
    expect(view.city).toBe('Karachi')
    expect(JSON.stringify(view)).not.toMatch(/Amina|0300|42101|webm|audio/i)
    expect(view).not.toHaveProperty('reporterName')
    expect(view).not.toHaveProperty('reporterPhone')
    expect(view).not.toHaveProperty('reporterCnic')
  })
})
