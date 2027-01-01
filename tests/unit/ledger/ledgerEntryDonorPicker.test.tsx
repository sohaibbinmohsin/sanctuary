import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { LedgerEntryScreen } from '@/features/ledger/screens/LedgerEntryScreen'
import { getDonor, searchDonors } from '@/features/donors/domain/donors'
import {
  addLedgerEntry,
  getLedgerEntry,
  updateLedgerEntry,
} from '@/features/ledger/domain/ledger'

const memberState = {
  orgId: 'org-1',
  currency: 'PKR' as const,
  hasModule: (m: string) => m === 'ledger' || m === 'donors',
}

const dbState = {
  getAll: vi.fn(async () => []),
  getOptional: vi.fn(async () => null),
}

vi.mock('@powersync/react', () => ({
  useQuery: () => ({ data: [] }),
}))
vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => dbState,
}))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({ member: memberState }),
}))
vi.mock('@/features/ledger/domain/ledger', async () => {
  const actual = await vi.importActual<
    typeof import('@/features/ledger/domain/ledger')
  >('@/features/ledger/domain/ledger')
  return {
    ...actual,
    listLedgerCategories: vi.fn(async () => [
      { id: 'in-1', label: 'Donation', direction: 'in', archived: 0 },
      { id: 'out-1', label: 'Food', direction: 'out', archived: 0 },
    ]),
    getLedgerEntry: vi.fn(async () => null),
    addLedgerEntry: vi.fn(async () => ({ id: 'entry-new' })),
    updateLedgerEntry: vi.fn(async () => undefined),
  }
})
vi.mock('@/features/donors/domain/donors', () => ({
  getDonor: vi.fn(async () => null),
  searchDonors: vi.fn(async () => []),
}))
vi.mock('@/shared/ui/ConfirmDialog', () => ({
  useConfirm: () => vi.fn(),
}))

const linkedEntry = {
  id: 'entry-1',
  org_id: 'org-1',
  category_id: 'in-1',
  direction: 'in',
  amount_cents: 500000,
  currency: 'PKR',
  entry_date: '2026-01-15',
  notes: '',
  animal_id: null,
  donor_id: 'donor-1',
  is_anonymous: 1,
  hide_from_public: 0,
  created_at: '2026-01-15T00:00:00.000Z',
}

const memberA = {
  id: 'donor-1',
  org_id: 'org-1',
  display_name: 'Member A',
  membership_type_id: null,
  monthly_amount_cents: null,
  currency: null,
  archived: 1,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
}

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/ledger/new']}>
      <Routes>
        <Route path="/ledger/new" element={<LedgerEntryScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

function renderEdit() {
  return render(
    <MemoryRouter initialEntries={['/ledger/entry-1']}>
      <Routes>
        <Route path="/ledger/:id" element={<LedgerEntryScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LedgerEntryScreen donor picker', () => {
  beforeEach(() => {
    memberState.hasModule = (m: string) => m === 'ledger' || m === 'donors'
    vi.mocked(getLedgerEntry).mockReset()
    vi.mocked(getLedgerEntry).mockResolvedValue(null)
    vi.mocked(addLedgerEntry).mockClear()
    vi.mocked(updateLedgerEntry).mockClear()
    vi.mocked(getDonor).mockReset()
    vi.mocked(getDonor).mockResolvedValue(null)
    vi.mocked(searchDonors).mockReset()
    vi.mocked(searchDonors).mockResolvedValue([])
  })

  it('shows Link to a donor for money in when Donors is on', async () => {
    renderNew()
    expect(await screen.findByText('Link to a donor')).toBeInTheDocument()
    expect(screen.getByText('Link to an animal')).toBeInTheDocument()
  })

  it('hides Link to a donor when Donors is off', async () => {
    memberState.hasModule = (m: string) => m === 'ledger'
    renderNew()
    expect(await screen.findByText('Link to an animal')).toBeInTheDocument()
    expect(screen.queryByText('Link to a donor')).toBeNull()
  })

  it('hides Link to a donor for money out', async () => {
    renderNew()
    expect(await screen.findByText('Link to a donor')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Category' }))
    fireEvent.click(await screen.findByRole('option', { name: /Food \(money out\)/i }))
    expect(screen.queryByText('Link to a donor')).toBeNull()
  })

  it('loads an archived linked donor on edit and keeps the link on save', async () => {
    vi.mocked(getLedgerEntry).mockResolvedValue(
      linkedEntry as Awaited<ReturnType<typeof getLedgerEntry>>,
    )
    vi.mocked(getDonor).mockResolvedValue(
      memberA as Awaited<ReturnType<typeof getDonor>>,
    )
    renderEdit()
    expect(await screen.findByText('Member A')).toBeInTheDocument()
    expect(screen.getByText('Link to a donor')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(updateLedgerEntry).toHaveBeenCalled()
    })
    expect(vi.mocked(updateLedgerEntry).mock.calls[0]?.[2]).toMatchObject({
      donorId: 'donor-1',
      isAnonymous: true,
      hideFromPublic: false,
    })
  })

  it('passes a picked donorId into addLedgerEntry', async () => {
    vi.mocked(searchDonors).mockResolvedValue([
      memberA as Awaited<ReturnType<typeof searchDonors>>[number],
    ])
    renderNew()
    expect(await screen.findByText('Link to a donor')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search donor to link'), {
      target: { value: 'Member' },
    })
    fireEvent.click(await screen.findByRole('option', { name: 'Member A' }))
    fireEvent.change(screen.getByLabelText(/Amount/), {
      target: { value: '50' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save entry' }))
    await waitFor(() => {
      expect(addLedgerEntry).toHaveBeenCalled()
    })
    expect(vi.mocked(addLedgerEntry).mock.calls[0]?.[1]).toMatchObject({
      donorId: 'donor-1',
    })
  })
})
