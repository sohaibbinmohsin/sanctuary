import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonorFormScreen } from '@/features/donors/screens/DonorFormScreen'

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

describe('DonorFormScreen', () => {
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
})
