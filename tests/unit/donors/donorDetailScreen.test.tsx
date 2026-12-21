import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonorDetailScreen } from '@/features/donors/screens/DonorDetailScreen'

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

describe('DonorDetailScreen', () => {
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
})
