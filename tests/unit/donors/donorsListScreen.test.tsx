import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { DonorsListScreen } from '@/features/donors/screens/DonorsListScreen'
import { listDonors } from '@/features/donors/domain/donors'

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => ({}) }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: {
      orgId: 'org-1',
      currency: 'PKR',
      hasModule: () => true,
    },
  }),
}))
vi.mock('@/features/donors/domain/donors', () => ({
  listDonors: vi.fn(async () => [
    {
      id: 'donor-1',
      display_name: 'Member A',
      membership_type_label: 'Type One',
      monthly_amount_cents: 500000,
      currency: 'PKR',
      archived: 0,
    },
  ]),
}))

describe('DonorsListScreen', () => {
  beforeEach(() => {
    vi.mocked(listDonors).mockReset()
    vi.mocked(listDonors).mockResolvedValue([
      {
        id: 'donor-1',
        display_name: 'Member A',
        membership_type_label: 'Type One',
        monthly_amount_cents: 500000,
        currency: 'PKR',
        archived: 0,
      },
    ] as Awaited<ReturnType<typeof listDonors>>)
  })

  it('shows name, membership type, and monthly amount', async () => {
    render(
      <MemoryRouter>
        <DonorsListScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Donors' })).toBeInTheDocument()
    expect(screen.getByText('monthly commitments for this shelter.')).toBeInTheDocument()
    expect(await screen.findByText('Member A')).toBeInTheDocument()
    expect(screen.getByText('Type One')).toBeInTheDocument()
    expect(screen.getByText(/PKR/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add donor' })).toHaveAttribute(
      'href',
      '/donors/new',
    )
  })

  it('shows copy when search matches no donors', async () => {
    render(
      <MemoryRouter>
        <DonorsListScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Member A')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search donors'), {
      target: { value: 'No such member' },
    })
    expect(screen.getByText('No donors match that name.')).toBeInTheDocument()
    expect(screen.queryByText('Member A')).not.toBeInTheDocument()
  })

  it('shows an error when listDonors rejects', async () => {
    vi.mocked(listDonors).mockRejectedValue(new Error('list failed'))
    render(
      <MemoryRouter>
        <DonorsListScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Could not load donors.')).toBeInTheDocument()
    expect(screen.queryByText('No donors yet')).not.toBeInTheDocument()
  })
})
