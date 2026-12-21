import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonorDetailScreen } from '@/features/donors/screens/DonorDetailScreen'
import { archiveDonor, getDonor } from '@/features/donors/domain/donors'

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => ({}) }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: {
      orgId: 'org-1',
      currency: 'PKR',
      hasModule: (m: string) => m === 'donors' || m === 'ledger',
    },
  }),
}))
vi.mock('@/shared/ui/ConfirmDialog', () => ({
  useConfirm: () => vi.fn(async () => true),
}))
vi.mock('@/features/donors/domain/donors', () => ({
  getDonor: vi.fn(async () => ({
    id: 'donor-1',
    org_id: 'org-1',
    display_name: 'Member A',
    membership_type_label: 'Type One',
    monthly_amount_cents: 500000,
    currency: 'PKR',
    archived: 0,
  })),
  archiveDonor: vi.fn(),
}))
vi.mock('@/features/donors/domain/receivedMonths', async () => {
  const actual = await vi.importActual<
    typeof import('@/features/donors/domain/receivedMonths')
  >('@/features/donors/domain/receivedMonths')
  return {
    ...actual,
    listReceivedMonths: vi.fn(async () => ['2026-12']),
    toggleReceivedMonth: vi.fn(),
  }
})
vi.mock('@/features/ledger/domain/ledger', () => ({
  listGiftsForDonor: vi.fn(async () => []),
  formatCurrency: (cents: number) => `PKR ${cents / 100}`,
}))

const memberA = {
  id: 'donor-1',
  org_id: 'org-1',
  display_name: 'Member A',
  membership_type_label: 'Type One',
  monthly_amount_cents: 500000,
  currency: 'PKR',
  archived: 0,
}

describe('DonorDetailScreen', () => {
  beforeEach(() => {
    vi.mocked(getDonor).mockReset()
    vi.mocked(getDonor).mockImplementation(async (_db, id) => {
      if (id === 'donor-1') {
        return memberA as Awaited<ReturnType<typeof getDonor>>
      }
      return null
    })
    vi.mocked(archiveDonor).mockReset()
    vi.mocked(archiveDonor).mockResolvedValue(undefined)
  })

  it('shows membership fields, received months, and empty gifts copy', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/donor-1']}>
        <Routes>
          <Route path="/donors/:id" element={<DonorDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Member A' })).toBeInTheDocument()
    expect(screen.getByText('Type One')).toBeInTheDocument()
    expect(screen.getByText('Months received')).toBeInTheDocument()
    expect(screen.getByText('Linked gifts')).toBeInTheDocument()
    expect(screen.getByText('No gifts linked yet')).toBeInTheDocument()
  })

  it('lists only months that were received', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/donor-1']}>
        <Routes>
          <Route path="/donors/:id" element={<DonorDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Member A' })).toBeInTheDocument()
    expect(screen.getByText(/2026-12/)).toBeInTheDocument()
    expect(screen.queryAllByText(/Not received/)).toHaveLength(0)
    expect(screen.queryByText(/2026-11/)).not.toBeInTheDocument()
  })

  it('shows not found for a missing donor id', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/missing']}>
        <Routes>
          <Route path="/donors/:id" element={<DonorDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Donor not found' }),
    ).toBeInTheDocument()
  })

  it('clears not found when navigating from a missing id to a real donor', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/missing']}>
        <Routes>
          <Route
            path="/donors/:id"
            element={
              <>
                <DonorDetailScreen />
                <Link to="/donors/donor-1">Open Member A</Link>
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Donor not found' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Open Member A' }))
    expect(
      await screen.findByRole('heading', { name: 'Member A' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Donor not found' }),
    ).not.toBeInTheDocument()
  })

  it('shows an error when getDonor rejects', async () => {
    vi.mocked(getDonor).mockRejectedValue(new Error('load failed'))
    render(
      <MemoryRouter initialEntries={['/donors/donor-1']}>
        <Routes>
          <Route path="/donors/:id" element={<DonorDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Could not load donor.')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Donors' }),
    ).not.toBeInTheDocument()
  })

  it('shows an error and stays on the page when archiveDonor rejects', async () => {
    vi.mocked(archiveDonor).mockRejectedValue(new Error('archive failed'))
    render(
      <MemoryRouter initialEntries={['/donors/donor-1']}>
        <Routes>
          <Route path="/donors/:id" element={<DonorDetailScreen />} />
          <Route path="/donors" element={<p>Donors list</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Member A' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText('archive failed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Member A' })).toBeInTheDocument()
    expect(screen.queryByText('Donors list')).not.toBeInTheDocument()
  })
})
