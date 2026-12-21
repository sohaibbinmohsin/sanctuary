import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { LossReportsListScreen } from '@/features/reports/screens/LossReportsListScreen'
import { LossReportDetailScreen } from '@/features/reports/screens/LossReportDetailScreen'
import { supabase } from '@/shared/lib/supabase'

const listLossReports = vi.fn()
const getLossReport = vi.fn()

vi.mock('@/features/reports/domain/lossReports', () => ({
  listLossReports: (...args: unknown[]) => listLossReports(...args),
  getLossReport: (...args: unknown[]) => getLossReport(...args),
}))

vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: { orgId: 'org-1', orgName: 'Sanctuary', hasModule: () => true },
  }),
}))

const sample = {
  id: 'loss-1',
  report_number: 'LOSS-R101',
  city: 'Karachi',
  location_area: 'Clifton',
  found_at: '2026-12-20T09:30:00.000Z',
  reporter_name: 'Amina Khan',
  reporter_phone: '03001234567',
  reporter_cnic: '42101-1234567-1',
  food_text: 'Homemade rice',
  food_audio_key: 'public/loss/a/food.webm',
  medicine_text: 'Dewormer',
  medicine_audio_key: null,
  recent_change_text: 'New litter',
  recent_change_audio_key: null,
  other_animals_text: 'A second cat is sick',
  other_animals_audio_key: null,
  place_audio_key: null,
  when_audio_key: null,
  created_at: '2026-12-21T10:00:00.000Z',
  media: [{ id: 'm1', r2_key: 'public/loss/a/photo.jpg', kind: 'photo' }],
}

describe('staff loss reports', () => {
  beforeEach(() => {
    listLossReports.mockReset()
    getLossReport.mockReset()
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: {
        session: { user: { email: 'sohaibbinmohsin@gmail.com' } } as never,
      },
      error: null,
    })
  })

  it('lists submitted loss reports for staff', async () => {
    listLossReports.mockResolvedValue([sample])
    render(
      <MemoryRouter initialEntries={['/reports/loss']}>
        <Routes>
          <Route path="/reports/loss" element={<LossReportsListScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('LOSS-R101')).toBeInTheDocument()
    })
    expect(screen.getByText(/Clifton/)).toBeInTheDocument()
  })

  it('shows contact and stored audio on the staff detail screen', async () => {
    getLossReport.mockResolvedValue(sample)
    render(
      <MemoryRouter initialEntries={['/reports/loss/loss-1']}>
        <Routes>
          <Route path="/reports/loss/:id" element={<LossReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('Amina Khan')).toBeInTheDocument()
    })
    expect(screen.getByText('03001234567')).toBeInTheDocument()
    expect(screen.getByText(/Homemade rice/)).toBeInTheDocument()
    expect(document.querySelector('audio')).not.toBeNull()
  })
})
