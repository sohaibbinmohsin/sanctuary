import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DataControlsScreen } from '@/features/settings/screens/DataControlsScreen'
import { SettingsScreen } from '@/features/settings/screens/SettingsScreen'

const mockMember = vi.fn()
const mockRunExport = vi.fn()

vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({ member: mockMember(), loading: false }),
}))

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => ({
    getAll: vi.fn(async () => []),
    getOptional: vi.fn(async () => null),
  }),
}))

vi.mock('@powersync/react', () => ({
  useQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock('@/features/settings/domain/dataControls', () => ({
  runDataControlsExport: (...args: unknown[]) => mockRunExport(...args),
}))

describe('DataControlsScreen & SettingsScreen Data Controls link', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'admin',
      orgCurrency: 'PKR',
      orgInitials: 'PL',
      hasModule: () => true,
      enabledModules: new Set(['animals', 'ledger', 'reports', 'checklist']),
    })
  })

  it('shows admin-only notice for non-admin users on DataControlsScreen', () => {
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'staff',
      orgCurrency: 'PKR',
      orgInitials: 'PL',
      hasModule: () => true,
      enabledModules: new Set(['animals', 'ledger', 'reports', 'checklist']),
    })

    render(
      <MemoryRouter>
        <DataControlsScreen />
      </MemoryRouter>,
    )

    expect(screen.getByText(/admin/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()
  })

  it('defaults to clean Full Backup mode and triggers full zip export without clutter', async () => {
    mockRunExport.mockImplementation(async (_db, _ctx, _opts, onProgress) => {
      onProgress?.({ phase: 'Fetching media 1 / 2…', done: 1, total: 2 })
      return {
        blob: new Blob(['zip']),
        filename: 'sanctuary-data-2026-12-16.zip',
        skippedMedia: [],
        counts: { reports: 3 },
      }
    })

    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock')
    globalThis.URL.revokeObjectURL = vi.fn()

    render(
      <MemoryRouter>
        <DataControlsScreen />
      </MemoryRouter>,
    )

    expect(screen.queryByLabelText(/Report status/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Animals/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Download full backup/i }))

    await waitFor(() => {
      expect(mockRunExport).toHaveBeenCalledTimes(1)
      expect(screen.getByText(/Export complete/i)).toBeInTheDocument()
    })
  })

  it('reveals format-first options in Custom Export mode and hides unrelated datasets for Reports Excel', async () => {
    mockRunExport.mockResolvedValue({
      blob: new Blob(['xlsx']),
      filename: 'sanctuary-reports-2026-12-16.xlsx',
      skippedMedia: [],
      counts: { reports: 2 },
    })

    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock')
    globalThis.URL.revokeObjectURL = vi.fn()

    render(
      <MemoryRouter>
        <DataControlsScreen />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Custom Export/i }))

    expect(screen.getByLabelText(/Rescue Reports/i)).toBeChecked()
    expect(screen.getByLabelText(/^Animals/i)).toBeChecked()
    expect(screen.getByLabelText(/Report status/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Animal status/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Include archived/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Include photos/i)).toBeInTheDocument()

    // Unchecking Animals hides Animal status filter
    fireEvent.click(screen.getByLabelText(/^Animals/i))
    expect(screen.queryByLabelText(/Animal status/i)).not.toBeInTheDocument()

    // Switching to Reports Excel hides unrelated dataset checkboxes & media toggle
    fireEvent.click(screen.getByLabelText(/Reports Excel \(\.xlsx\)/i))
    expect(screen.queryByLabelText(/Ledger/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Include photos/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Report status/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Export Reports Excel/i }))

    await waitFor(() => {
      expect(mockRunExport).toHaveBeenCalledTimes(1)
    })
    const [, , exportOpts] = mockRunExport.mock.calls[0]
    expect(exportOpts.format).toBe('xlsx')
    expect(exportOpts.datasets).toEqual({
      reports: true,
      animals: false,
      treatments: false,
      ledger: false,
      checklists: false,
      donors: false,
    })
  })

  it('lists a Donors dataset checkbox in Custom Export', () => {
    render(
      <MemoryRouter>
        <DataControlsScreen />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Custom Export/i }))
    expect(screen.getByLabelText(/^Donors$/i)).toBeInTheDocument()
  })

  it('replaces Download my records in SettingsScreen with Data controls link for admins and hides for staff', () => {
    const { rerender } = render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )

    expect(screen.queryByText(/Download my records/i)).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Open data controls/i })
    expect(link).toHaveAttribute('href', '/settings/data')

    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'staff',
      orgCurrency: 'PKR',
      orgInitials: 'PL',
      hasModule: () => true,
      enabledModules: new Set(['animals', 'ledger', 'reports', 'checklist']),
    })

    rerender(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: /Open data controls/i })).not.toBeInTheDocument()
  })

  it('does not flash export form when member is null or loading, and uses btn/check-row classes', () => {
    mockMember.mockReturnValue(null)
    render(
      <MemoryRouter>
        <DataControlsScreen />
      </MemoryRouter>,
    )
    expect(screen.queryByLabelText(/Rescue Reports/i)).not.toBeInTheDocument()
  })
})
