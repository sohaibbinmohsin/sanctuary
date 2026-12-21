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

  it('loads a cancelled case from the public tracker RPC and shows the stored reason', async () => {
    rpcMock.mockImplementation(async (fn: string) => {
      if (fn === 'get_public_report_by_number') {
        return {
          data: {
            ...cancelledReport,
            report_number: 'SANCTUARY-0201',
            dismissal_reason: 'Outside our service area',
          },
          error: null,
        }
      }
      return { data: { resumed: true, status: 'logged' }, error: null }
    })

    render(
      <MemoryRouter initialEntries={['/report/track/SANCTUARY-0201']}>
        <Routes>
          <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Case #0201' })).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()
    expect(screen.getByText('This case was rejected')).toBeInTheDocument()
    expect(screen.getByText('Outside our service area')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /resume/i })).toBeInTheDocument()
    expect(screen.queryByText(/could not find a rescue report/i)).not.toBeInTheDocument()
  })

  it('shows rejection and resume without inventing a reason when none was saved', async () => {
    rpcMock.mockImplementation(async (fn: string) => {
      if (fn === 'get_public_report_by_number') {
        return {
          data: {
            ...cancelledReport,
            report_number: 'SANCTUARY-0202',
            dismissal_reason: null,
          },
          error: null,
        }
      }
      return { data: { resumed: true, status: 'logged' }, error: null }
    })

    render(
      <MemoryRouter initialEntries={['/report/track/SANCTUARY-0202']}>
        <Routes>
          <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('This case was rejected')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /resume/i })).toBeInTheDocument()
    expect(screen.queryByText(/^Reason:/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/The reason is below/i)).not.toBeInTheDocument()
  })

  it('keeps the case rejected when resume cannot update the public record', async () => {
    rpcMock.mockImplementation(async (fn: string) => {
      if (fn === 'get_public_report_by_number') {
        return {
          data: {
            ...cancelledReport,
            report_number: 'SANCTUARY-0203',
            dismissal_reason: null,
          },
          error: null,
        }
      }
      return { data: null, error: { message: 'Could not find the function' } }
    })

    render(
      <MemoryRouter initialEntries={['/report/track/SANCTUARY-0203']}>
        <Routes>
          <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('This case was rejected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /resume/i }))

    expect(await screen.findByText(/Could not resume this case/i)).toBeInTheDocument()
    expect(screen.getByText('This case was rejected')).toBeInTheDocument()
    expect(screen.getByText('Rejected')).toBeInTheDocument()
  })
})
