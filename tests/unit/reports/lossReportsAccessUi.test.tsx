import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ReportsListScreen } from '@/features/reports/screens/ReportsListScreen'
import { LossReportsListScreen } from '@/features/reports/screens/LossReportsListScreen'
import { LossReportDetailScreen } from '@/features/reports/screens/LossReportDetailScreen'
import { supabase } from '@/shared/lib/supabase'
import * as domainModule from '@/features/reports/domain/rescueReports'
import { invalidateReportsCache } from '@/features/reports/domain/reportsCache'
import * as useIsMobileHook from '@/shared/hooks/useIsMobile'

const listLossReports = vi.fn()
const getLossReport = vi.fn()

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => ({}) }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: { orgId: 'org-1', orgName: 'Sanctuary', orgInitials: 'SAN', hasModule: () => true },
  }),
}))
vi.mock('@/features/reports/domain/lossReports', () => ({
  listLossReports: (...args: unknown[]) => listLossReports(...args),
  getLossReport: (...args: unknown[]) => getLossReport(...args),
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
  food_audio_key: null,
  medicine_text: 'Dewormer',
  medicine_audio_key: null,
  recent_change_text: 'New litter',
  recent_change_audio_key: null,
  other_animals_text: 'A second cat is sick',
  other_animals_audio_key: null,
  place_audio_key: null,
  when_audio_key: null,
  created_at: '2026-12-21T10:00:00.000Z',
  media: [],
}

function mockSessionEmail(email: string | null) {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({
    data: {
      session: email ? ({ user: { email } } as never) : null,
    },
    error: null,
  })
}

describe('loss report access in the staff UI', () => {
  beforeEach(() => {
    listLossReports.mockReset()
    getLossReport.mockReset()
    listLossReports.mockResolvedValue([sample])
    getLossReport.mockResolvedValue(sample)
    invalidateReportsCache()
    vi.spyOn(useIsMobileHook, 'useIsMobile').mockReturnValue(false)
    vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([])
    vi.spyOn(domainModule, 'getRescueOperationsSummary').mockResolvedValue({
      total: 0,
      awaitingTriage: 0,
      inProgress: 0,
      resolved: 0,
      inField: 0,
      attended: 0,
      cancelled: 0,
    })
  })

  it('lets sohaibbinmohsin@gmail.com see the Loss reports link, list, and detail', async () => {
    mockSessionEmail('sohaibbinmohsin@gmail.com')

    const reports = render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('link', { name: /loss reports/i })).toHaveAttribute(
      'href',
      '/reports/loss',
    )
    reports.unmount()

    const list = render(
      <MemoryRouter initialEntries={['/reports/loss']}>
        <Routes>
          <Route path="/reports/loss" element={<LossReportsListScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('LOSS-R101')).toBeInTheDocument()
    list.unmount()

    render(
      <MemoryRouter initialEntries={['/reports/loss/loss-1']}>
        <Routes>
          <Route path="/reports/loss/:id" element={<LossReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Amina Khan')).toBeInTheDocument()
  })

  it('hides loss reports from another signed-in account', async () => {
    mockSessionEmail('other.staff@example.com')

    const reports = render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /loss reports/i })).not.toBeInTheDocument()
    })
    reports.unmount()

    const list = render(
      <MemoryRouter initialEntries={['/reports/loss']}>
        <Routes>
          <Route path="/reports" element={<div>Reports home</div>} />
          <Route path="/reports/loss" element={<LossReportsListScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.queryByText('LOSS-R101')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: /loss reports/i })).not.toBeInTheDocument()
    })
    expect(listLossReports).not.toHaveBeenCalled()
    list.unmount()

    render(
      <MemoryRouter initialEntries={['/reports/loss/loss-1']}>
        <Routes>
          <Route path="/reports" element={<div>Reports home</div>} />
          <Route path="/reports/loss/:id" element={<LossReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.queryByText('Amina Khan')).not.toBeInTheDocument()
      expect(screen.queryByText('03001234567')).not.toBeInTheDocument()
    })
    expect(getLossReport).not.toHaveBeenCalled()
  })
})
