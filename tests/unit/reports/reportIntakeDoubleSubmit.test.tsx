import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ReportIntakeScreen } from '@/features/reports/screens/ReportIntakeScreen'
import * as domainModule from '@/features/reports/domain/rescueReports'

const mockDb = { execute: vi.fn(), getAll: vi.fn().mockResolvedValue([]) }

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => mockDb }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: { orgId: 'org-1', orgInitials: 'PLAY', serviceCities: ['Lahore'] },
  }),
}))

describe('ReportIntakeScreen double submit', () => {
  it('creates only one staff report when submit is clicked twice', async () => {
    vi.spyOn(domainModule, 'generateReportNumber').mockResolvedValue('PLAY-R11')
    vi.spyOn(domainModule, 'createAnimalFromRescueReport').mockResolvedValue('animal-1')
    vi.spyOn(domainModule, 'updateRescueReport').mockResolvedValue(undefined)
    let resolveCreate: (value: any) => void = () => {}
    const createReportSpy = vi.spyOn(domainModule, 'createRescueReport').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve
        }),
    )

    render(
      <MemoryRouter initialEntries={['/reports/new?type=walk-in']}>
        <Routes>
          <Route path="/reports/new" element={<ReportIntakeScreen />} />
          <Route path="/reports/:id" element={<div>Detail</div>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Dog' }))
    fireEvent.change(screen.getByLabelText(/Chief complaint \/ Injury/i), {
      target: { value: 'Limping' },
    })
    fireEvent.change(screen.getByLabelText(/City/i), { target: { value: 'Lahore' } })
    fireEvent.change(screen.getByLabelText(/Area \/ Neighborhood/i), {
      target: { value: 'Garden Town' },
    })
    fireEvent.change(screen.getByLabelText(/^Phone/i), { target: { value: '0300 0000000' } })
    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Reporter A' } })
    fireEvent.change(screen.getByLabelText(/^CNIC/i), { target: { value: '00000-0000000-0' } })

    const submit = screen.getByRole('button', { name: /Log walk-in intake/i })
    fireEvent.click(submit)
    fireEvent.click(submit)

    await waitFor(() => {
      expect(createReportSpy.mock.calls.length).toBeGreaterThan(0)
    })
    expect(createReportSpy).toHaveBeenCalledTimes(1)

    resolveCreate({
      id: 'rep-walkin',
      org_id: 'org-1',
      report_number: 'PLAY-R11',
      status: 'logged',
    })
  })
})
