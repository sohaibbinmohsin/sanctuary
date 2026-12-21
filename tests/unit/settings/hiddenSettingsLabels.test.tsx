import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { SettingsScreen } from '@/features/settings/screens/SettingsScreen'

const memberState = {
  orgId: 'org-1',
  orgName: 'Test Shelter',
  orgInitials: 'TS',
  role: 'staff' as const,
  currency: 'PKR' as const,
  enabledModules: new Set(['ledger', 'donors']),
  hasModule: (m: string) => m === 'ledger' || m === 'donors',
}

const statusRows: Array<Record<string, unknown>> = []
const categoryRows: Array<Record<string, unknown>> = []
const membershipTypeRows: Array<Record<string, unknown>> = []

function filterArchived(
  rows: Array<Record<string, unknown>>,
  sql: string,
) {
  const includeArchived = sql.includes('archived = 0') === false
  return rows.filter((row) => includeArchived || row.archived === 0)
}

const dbState = {
  getAll: vi.fn(async (sql: string) => {
    if (sql.includes('FROM animal_statuses')) {
      return filterArchived(statusRows, sql)
    }
    if (sql.includes('FROM ledger_categories')) {
      return filterArchived(categoryRows, sql)
    }
    if (sql.includes('FROM membership_types')) {
      return filterArchived(membershipTypeRows, sql)
    }
    return []
  }),
  getOptional: vi.fn(async () => null),
  execute: vi.fn(async (sql: string, params?: unknown[]) => {
    if (sql.includes('UPDATE animal_statuses SET archived = 1')) {
      const row = statusRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 1
    }
    if (sql.includes('UPDATE animal_statuses SET archived = 0')) {
      const row = statusRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 0
    }
    if (sql.includes('UPDATE ledger_categories SET archived = 1')) {
      const row = categoryRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 1
    }
    if (sql.includes('UPDATE ledger_categories SET archived = 0')) {
      const row = categoryRows.find((item) => item.id === params?.[0])
      if (row) row.archived = 0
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

function seedRows() {
  statusRows.length = 0
  categoryRows.length = 0
  membershipTypeRows.length = 0
  statusRows.push(
    {
      id: 'st-intake',
      org_id: 'org-1',
      label: 'Intake',
      sort_order: 1,
      counts_as_in_care: 1,
      archived: 0,
      created_at: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'st-hidden',
      org_id: 'org-1',
      label: 'Foster Hold',
      sort_order: 2,
      counts_as_in_care: 1,
      archived: 1,
      created_at: '2026-12-01T00:00:00.000Z',
    },
  )
  categoryRows.push(
    {
      id: 'cat-active',
      org_id: 'org-1',
      label: 'Donations',
      direction: 'in',
      archived: 0,
      created_at: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'cat-hidden',
      org_id: 'org-1',
      label: 'Old Fuel',
      direction: 'out',
      archived: 1,
      created_at: '2026-12-01T00:00:00.000Z',
    },
  )
  membershipTypeRows.push({
    id: 't-hidden',
    org_id: 'org-1',
    label: 'Type Hidden',
    archived: 1,
    created_at: '2026-12-01T00:00:00.000Z',
  })
}

describe('Settings hidden labels', () => {
  beforeEach(() => {
    seedRows()
    dbState.getAll.mockClear()
    dbState.execute.mockClear()
  })

  it('keeps hidden statuses, categories, and membership types visible and lets staff unhide them', async () => {
    render(
      <MemoryRouter>
        <SettingsScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Foster Hold')).toBeInTheDocument()
    expect(screen.getByText('Old Fuel')).toBeInTheDocument()
    expect(screen.getByText('Type Hidden')).toBeInTheDocument()
    expect(screen.getByText('Foster Hold').closest('li')).toHaveClass(
      'settings-group__item--hidden',
    )
    expect(screen.getByText('Old Fuel').closest('li')).toHaveClass(
      'settings-group__item--hidden',
    )
    expect(screen.getByText('Type Hidden').closest('li')).toHaveClass(
      'settings-group__item--hidden',
    )

    fireEvent.click(
      screen
        .getByText('Animal statuses')
        .closest('.panel')!
        .querySelector('button[aria-expanded]') as HTMLButtonElement,
    )
    const hiddenStatus = await screen.findByDisplayValue('Foster Hold')
    expect(hiddenStatus).toBeDisabled()
    expect(hiddenStatus.closest('.list-item')).toHaveClass('list-item--hidden')

    fireEvent.click(
      screen
        .getByText('Ledger & currency')
        .closest('.panel')!
        .querySelector('button[aria-expanded]') as HTMLButtonElement,
    )
    const hiddenCategory = await screen.findByDisplayValue('Old Fuel')
    expect(hiddenCategory).toBeDisabled()
    expect(hiddenCategory.closest('.list-item')).toHaveClass('list-item--hidden')

    fireEvent.click(
      screen
        .getByText('Membership types')
        .closest('.panel')!
        .querySelector('button[aria-expanded]') as HTMLButtonElement,
    )
    const hiddenType = await screen.findByDisplayValue('Type Hidden')
    expect(hiddenType).toBeDisabled()
    expect(hiddenType.closest('.list-item')).toHaveClass('list-item--hidden')

    const unhideButtons = screen.getAllByRole('button', { name: 'Unhide' })
    expect(unhideButtons).toHaveLength(3)
    fireEvent.click(unhideButtons[0]!)
    fireEvent.click(unhideButtons[1]!)
    fireEvent.click(unhideButtons[2]!)

    await waitFor(() => {
      expect(statusRows.find((row) => row.id === 'st-hidden')?.archived).toBe(0)
      expect(categoryRows.find((row) => row.id === 'cat-hidden')?.archived).toBe(
        0,
      )
      expect(
        membershipTypeRows.find((row) => row.id === 't-hidden')?.archived,
      ).toBe(0)
    })
  })
})
