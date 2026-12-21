import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { SettingsScreen } from '@/features/settings/screens/SettingsScreen'
import { setPlaygroundMode } from '@/features/playground/mode'

const memberState = {
  orgId: 'org-1',
  orgName: 'Test Shelter',
  orgInitials: 'TS',
  role: 'staff' as const,
  currency: 'PKR' as const,
  enabledModules: new Set(['ledger', 'donors']),
  hasModule: (m: string) => m === 'ledger' || m === 'donors',
}

const membershipTypeRows: Array<Record<string, unknown>> = []

const dbState = {
  getAll: vi.fn(async (sql: string) => {
    if (sql.includes('FROM membership_types')) {
      const includeArchived = sql.includes('archived = 0') === false
      return membershipTypeRows.filter(
        (row) => includeArchived || row.archived === 0,
      )
    }
    return []
  }),
  getOptional: vi.fn(async () => null),
  execute: vi.fn(async (sql: string, params?: unknown[]) => {
    if (sql.includes('INSERT INTO membership_types')) {
      membershipTypeRows.push({
        id: params?.[0],
        org_id: params?.[1],
        label: params?.[2],
        archived: 0,
        created_at: params?.[3],
      })
    }
    if (sql.includes('UPDATE membership_types SET label')) {
      const row = membershipTypeRows.find((item) => item.id === params?.[1])
      if (row) row.label = params?.[0]
    }
    if (sql.includes('UPDATE membership_types SET archived = 1')) {
      const row = membershipTypeRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 1
    }
    if (sql.includes('UPDATE membership_types SET archived = 0')) {
      const row = membershipTypeRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 0
    }
  }),
}

vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({ member: memberState, loading: false }),
}))
vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => dbState,
}))
vi.mock('@powersync/react', () => ({
  useQuery: () => ({ data: [], isLoading: false }),
}))
vi.mock('@/shared/ui/ConfirmDialog', () => ({
  useConfirm: () => vi.fn(async () => true),
}))

function restoreDonorsOn() {
  memberState.hasModule = (m: string) => m === 'ledger' || m === 'donors'
  memberState.enabledModules = new Set(['ledger', 'donors'])
}

describe('Settings membership types', () => {
  beforeEach(() => {
    membershipTypeRows.length = 0
    dbState.getAll.mockClear()
    dbState.execute.mockClear()
  })

  afterEach(() => {
    setPlaygroundMode(false)
    restoreDonorsOn()
  })

  it('shows Membership types when Donors is on', async () => {
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Membership types')).toBeInTheDocument()
  })

  it('hides Membership types when Donors is off', async () => {
    memberState.hasModule = (m: string) => m === 'ledger'
    memberState.enabledModules = new Set(['ledger'])
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Ledger & currency')).toBeInTheDocument()
    expect(screen.queryByText('Membership types')).toBeNull()
  })

  it('shows Membership types in playground when default modules omit Donors', async () => {
    setPlaygroundMode(true)
    memberState.hasModule = (m: string) => m === 'ledger'
    memberState.enabledModules = new Set(['animals', 'checklist', 'ledger'])
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Ledger & currency')).toBeInTheDocument()
    expect(await screen.findByText('Membership types')).toBeInTheDocument()
  })

  it('lists active types and lets staff add, rename, and hide a type', async () => {
    membershipTypeRows.push({
      id: 't1',
      org_id: 'org-1',
      label: 'Type One',
      archived: 0,
      created_at: '2026-12-01T00:00:00.000Z',
    })
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Type One')).toBeInTheDocument()
    const membershipCard = screen.getByText('Membership types').closest('.panel')
    expect(membershipCard).not.toBeNull()
    fireEvent.click(
      membershipCard!.querySelector('button[aria-expanded]') as HTMLButtonElement,
    )

    const addInput = await screen.findByLabelText('New membership type')
    fireEvent.change(addInput, { target: { value: 'Type Two' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByDisplayValue('Type Two')).toBeInTheDocument()

    const renameInput = screen.getByDisplayValue('Type One')
    fireEvent.change(renameInput, { target: { value: 'Type Three' } })
    fireEvent.blur(renameInput)
    await waitFor(() => {
      expect(membershipTypeRows.find((row) => row.id === 't1')?.label).toBe(
        'Type Three',
      )
    })

    const hideButtons = screen.getAllByRole('button', { name: 'Hide' })
    fireEvent.click(hideButtons[0]!)
    await waitFor(() => {
      expect(membershipTypeRows.find((row) => row.id === 't1')?.archived).toBe(1)
    })
    const hiddenInput = await screen.findByDisplayValue('Type Three')
    expect(hiddenInput).toBeDisabled()
    expect(hiddenInput.closest('.list-item')).toHaveClass('list-item--hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Unhide' }))
    await waitFor(() => {
      expect(membershipTypeRows.find((row) => row.id === 't1')?.archived).toBe(0)
    })
    expect(await screen.findByDisplayValue('Type Three')).not.toBeDisabled()
  })
})
