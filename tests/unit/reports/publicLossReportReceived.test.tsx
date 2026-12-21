import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PublicLossReportReceivedScreen } from '@/features/reports/screens/PublicLossReportReceivedScreen'

vi.mock('@/shared/lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    rpc: vi.fn().mockResolvedValue({
      data: {
        report_number: 'LOSS-R101',
        created_at: '2026-12-21T10:00:00.000Z',
        city: 'Karachi',
        location_area: 'Clifton',
        found_at: '2026-12-20T09:30:00.000Z',
        reporter_name: 'Amina Khan',
        reporter_phone: '03001234567',
        reporter_cnic: '42101-1234567-1',
        food_audio_key: 'public/loss/a/food.webm',
      },
      error: null,
    }),
  },
}))

describe('PublicLossReportReceivedScreen', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('confirms receipt without showing contact or audio', async () => {
    render(
      <MemoryRouter initialEntries={['/report/loss/received/LOSS-R101']}>
        <Routes>
          <Route
            path="/report/loss/received/:reportNumber"
            element={<PublicLossReportReceivedScreen />}
          />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/LOSS-R101/)).toBeInTheDocument()
    })
    expect(screen.queryByText(/Amina Khan/)).not.toBeInTheDocument()
    expect(screen.queryByText(/03001234567/)).not.toBeInTheDocument()
    expect(screen.queryByText(/42101/)).not.toBeInTheDocument()
    expect(document.querySelector('audio')).toBeNull()
  })
})
