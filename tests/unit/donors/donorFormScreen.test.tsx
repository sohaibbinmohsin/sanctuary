import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonorFormScreen } from '@/features/donors/screens/DonorFormScreen'
import { getDonor, updateDonor } from '@/features/donors/domain/donors'
import { listMembershipTypes } from '@/features/donors/domain/membershipTypes'

const createDonor = vi.fn(async (..._args: unknown[]) => ({ id: 'donor-1' }))

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => ({}) }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: { orgId: 'org-1', currency: 'PKR', hasModule: () => true },
  }),
}))
vi.mock('@/features/donors/domain/membershipTypes', () => ({
  listMembershipTypes: vi.fn(async () => [
    { id: 'type-1', label: 'Type One', archived: 0 },
  ]),
}))
vi.mock('@/features/donors/domain/donors', () => ({
  createDonor: (...args: unknown[]) => createDonor(...args),
  getDonor: vi.fn(async () => null),
  updateDonor: vi.fn(),
}))

const memberA = {
  id: 'donor-1',
  org_id: 'org-1',
  display_name: 'Member A',
  membership_type_id: 'type-1',
  membership_type_label: 'Type One',
  monthly_amount_cents: 500000,
  currency: 'PKR',
  archived: 0,
  created_at: '2026-01-01T00:00:00.000Z',
}

describe('DonorFormScreen', () => {
  beforeEach(() => {
    createDonor.mockClear()
    vi.mocked(updateDonor).mockClear()
    vi.mocked(getDonor).mockReset()
    vi.mocked(getDonor).mockResolvedValue(null)
    vi.mocked(listMembershipTypes).mockReset()
    vi.mocked(listMembershipTypes).mockResolvedValue([
      { id: 'type-1', label: 'Type One', archived: 0 },
    ] as Awaited<ReturnType<typeof listMembershipTypes>>)
  })

  it('rejects an empty name and does not save', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/new']}>
        <Routes>
          <Route path="/donors/new" element={<DonorFormScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Save/i }))
    expect(await screen.findByText('Enter a donor name.')).toBeInTheDocument()
    expect(createDonor).not.toHaveBeenCalled()
  })

  it('shows not found for a missing edit id and does not save', async () => {
    render(
      <MemoryRouter initialEntries={['/donors/missing/edit']}>
        <Routes>
          <Route path="/donors/:id/edit" element={<DonorFormScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Donor not found' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save/i })).not.toBeInTheDocument()
    expect(updateDonor).not.toHaveBeenCalled()
  })

  it('shows not found when the donor belongs to another org', async () => {
    vi.mocked(getDonor).mockResolvedValue({
      ...memberA,
      org_id: 'org-2',
    } as Awaited<ReturnType<typeof getDonor>>)
    render(
      <MemoryRouter initialEntries={['/donors/donor-1/edit']}>
        <Routes>
          <Route path="/donors/:id/edit" element={<DonorFormScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Donor not found' }),
    ).toBeInTheDocument()
    expect(updateDonor).not.toHaveBeenCalled()
  })

  it('does not overwrite in-progress edits when membership types arrive late', async () => {
    let resolveTypes: (
      value: Awaited<ReturnType<typeof listMembershipTypes>>,
    ) => void = () => {}
    vi.mocked(listMembershipTypes).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveTypes = resolve
        }),
    )
    vi.mocked(getDonor).mockResolvedValue(
      memberA as Awaited<ReturnType<typeof getDonor>>,
    )

    render(
      <MemoryRouter initialEntries={['/donors/donor-1/edit']}>
        <Routes>
          <Route path="/donors/:id/edit" element={<DonorFormScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    const name = await screen.findByLabelText('Name')
    expect(name).toHaveValue('Member A')
    fireEvent.change(name, { target: { value: 'Member B' } })
    fireEvent.change(screen.getByLabelText(/Monthly amount/), {
      target: { value: '7500' },
    })

    resolveTypes([
      { id: 'type-1', label: 'Type One', archived: 0 },
    ] as Awaited<ReturnType<typeof listMembershipTypes>>)

    await waitFor(() => {
      expect(screen.getByLabelText('Name')).toHaveValue('Member B')
    })
    expect(screen.getByLabelText(/Monthly amount/)).toHaveValue('7500')
    expect(getDonor).toHaveBeenCalledTimes(1)
  })

  it('shows an error and clears loading when getDonor rejects', async () => {
    vi.mocked(getDonor).mockRejectedValue(new Error('load failed'))
    render(
      <MemoryRouter initialEntries={['/donors/donor-1/edit']}>
        <Routes>
          <Route path="/donors/:id/edit" element={<DonorFormScreen />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Could not load donor.')).toBeInTheDocument()
    expect(screen.queryByText('Loading donor…')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save/i })).not.toBeInTheDocument()
  })
})
