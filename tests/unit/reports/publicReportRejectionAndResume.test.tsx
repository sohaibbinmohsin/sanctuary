import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'

const cancelledReport = {
  id: 'rep-cancelled',
  report_number: 'SANCTUARY-0200',
  status: 'cancelled',
  species: 'Dog',
  animal_count: 1,
  chief_complaint: 'Injured paw',
  city: 'Lahore',
  location_area: 'Model Town',
  dismissal_reason: 'Animal already rescued by a neighbor',
  stage_logged_at: '2026-12-20T12:00:00Z',
  created_at: '2026-12-20T12:00:00Z',
}

const rpcMock = vi.fn()

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => ({
    getOptional: vi.fn().mockImplementation(async (_sql: string, params: string[]) => {
      if (params?.includes('SANCTUARY-0200') || params?.includes('0200')) {
        return cancelledReport
      }
      return null
    }),
    getAll: vi.fn().mockResolvedValue([]),
    execute: vi.fn().mockResolvedValue(undefined),
  }),
}))

vi.mock('@/shared/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}))

describe('PublicReportTrackScreen rejection and resume', () => {
  beforeEach(() => {
    localStorage.clear()
    rpcMock.mockReset()
    rpcMock.mockResolvedValue({ data: { resumed: true, status: 'logged' }, error: null })
  })

  it('shows the rejection and reason, and lets the reporter resume the case', async () => {
    render(
      <MemoryRouter initialEntries={['/report/track/SANCTUARY-0200']}>
        <Routes>
          <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Case #0200' })).toBeInTheDocument()
    expect(screen.getByText('This case was rejected')).toBeInTheDocument()
    expect(screen.getByText('Animal already rescued by a neighbor')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /resume/i }))

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('resume_public_report', {
        p_report_number: 'SANCTUARY-0200',
      })
    })
  })
})
