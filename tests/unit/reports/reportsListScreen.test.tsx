import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { ReportsListScreen } from '@/features/reports/screens/ReportsListScreen'
import * as domainModule from '@/features/reports/domain/rescueReports'
import { invalidateReportsCache, setCachedReports } from '@/features/reports/domain/reportsCache'
import * as useIsMobileHook from '@/shared/hooks/useIsMobile'

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => ({}) }))
vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({
    member: { orgId: 'org-1', orgInitials: 'PARC' },
  }),
}))

const IN_PROGRESS_STAGE_REPORTS = {
  accepted: {
    id: 'rep-accepted',
    org_id: 'org-1',
    report_number: 'PARC-R401',
    species: 'cat',
    chief_complaint: 'Waiting for team',
    status: 'accepted',
    location_area: 'Gulberg',
    created_at: new Date().toISOString(),
  },
  dispatched: {
    id: 'rep-dispatched',
    org_id: 'org-1',
    report_number: 'PARC-R402',
    species: 'dog',
    chief_complaint: 'Ambulance en route',
    status: 'dispatched',
    location_area: 'Johar Town',
    created_at: new Date().toISOString(),
  },
  attended: {
    id: 'rep-attended',
    org_id: 'org-1',
    report_number: 'PARC-R403',
    species: 'dog',
    chief_complaint: 'On scene',
    status: 'attended',
    location_area: 'Model Town',
    created_at: new Date().toISOString(),
  },
}

function mockInProgressStageReports() {
  vi.spyOn(domainModule, 'getRescueOperationsSummary').mockResolvedValue({
    total: 4,
    awaitingTriage: 0,
    inProgress: 3,
    resolved: 0,
    inField: 2,
    attended: 1,
    cancelled: 0,
  })

  vi.spyOn(domainModule, 'getRescueReports').mockImplementation(async (_db, _orgId, filter) => {
    if (filter === 'completed') {
      return [IN_PROGRESS_STAGE_REPORTS.attended] as any
    }
    return [IN_PROGRESS_STAGE_REPORTS.accepted, IN_PROGRESS_STAGE_REPORTS.dispatched] as any
  })
}

describe('ReportsListScreen', () => {
  beforeEach(() => {
    invalidateReportsCache()
    vi.spyOn(useIsMobileHook, 'useIsMobile').mockReturnValue(false)
  })
  it('renders timeline grouped reports, search bar, and header link', async () => {
    vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([
      {
        id: 'rep-1',
        org_id: 'org-1',
        report_number: 'PARC-R105',
        category: 'emergency',
        species: 'dog',
        chief_complaint: 'Hit by rickshaw • Fractured leg',
        status: 'logged',
        location_area: 'Burns Road',
        location_landmark: 'Near Fresco',
        reporter_name: 'Usman',
        reporter_phone: '0300-1234567',
        created_at: new Date().toISOString(),
      } as any,
    ])

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R105')).toBeInTheDocument()
    expect(screen.getByText('DOG')).toBeInTheDocument()
    expect(screen.getByText(/Hit by rickshaw/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Log report/i })).toHaveAttribute('href', '/reports/new')
    expect(screen.getByPlaceholderText(/Search by ID, species, complaint, or location/i)).toBeInTheDocument()
  })

  it('filters reports live via the search input', async () => {
    vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([
      {
        id: 'rep-1',
        org_id: 'org-1',
        report_number: 'PARC-R105',
        species: 'dog',
        chief_complaint: 'Hit by rickshaw',
        location_area: 'Burns Road',
        created_at: new Date().toISOString(),
      } as any,
      {
        id: 'rep-2',
        org_id: 'org-1',
        report_number: 'PARC-R106',
        species: 'cat',
        chief_complaint: 'Injured eye',
        location_area: 'Clifton',
        created_at: new Date().toISOString(),
      } as any,
    ])

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R105')).toBeInTheDocument()
    expect(screen.getByText('PARC-R106')).toBeInTheDocument()

    // Type 'Clifton' into search
    const searchInput = screen.getByPlaceholderText(/Search by ID, species, complaint, or location/i)
    fireEvent.change(searchInput, { target: { value: 'Clifton' } })

    expect(screen.queryByText('PARC-R105')).not.toBeInTheDocument()
    expect(screen.getByText('PARC-R106')).toBeInTheDocument()
  })

  it('renders standard EmptyState when no reports exist', async () => {
    vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([])

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('No reports yet')).toBeInTheDocument()
    const emptyAction = screen.getByRole('link', { name: /Log report/i })
    expect(emptyAction).toHaveAttribute('href', '/reports/new')
  })

  it('keeps Log report button in middle EmptyState when status filter has no reports', async () => {
    const getRescueReportsSpy = vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([])

    const { container } = render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    const inProgressChip = screen.getByRole('button', { name: 'In progress' })
    fireEvent.click(inProgressChip)

    await waitFor(() => {
      expect(getRescueReportsSpy).toHaveBeenCalledWith(expect.anything(), 'org-1', 'in_progress')
    })

    expect(await screen.findByText('No matches')).toBeInTheDocument()
    expect(container.querySelector('.page-header__actions')).toBeNull()
    const emptyStateLink = container.querySelector('.empty-state a[href="/reports/new"]')
    expect(emptyStateLink).not.toBeNull()
  })

  it('renders initial batch of 60 reports and expands when Load more is clicked', async () => {
    const mockReports = Array.from({ length: 80 }, (_, i) => ({
      id: `rep-${i + 1}`,
      org_id: 'org-1',
      report_number: `PARC-R${1001 + i}`,
      species: 'dog',
      chief_complaint: `Complaint ${i + 1}`,
      status: 'attended',
      location_area: 'Gulberg III',
      created_at: new Date(Date.now() - i * 3600000).toISOString(),
    }))

    vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue(mockReports as any)

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    // First card should be rendered
    expect(await screen.findByText('PARC-R1001')).toBeInTheDocument()
    // 60th card should be rendered
    expect(screen.getByText('PARC-R1060')).toBeInTheDocument()
    // 61st card should NOT be in DOM initially
    expect(screen.queryByText('PARC-R1061')).not.toBeInTheDocument()

    // "Load more (20 remaining)" button should be present
    const loadMoreBtn = screen.getByRole('button', { name: /Load more \(20 remaining\)/i })
    expect(loadMoreBtn).toBeInTheDocument()

    // Click Load more
    fireEvent.click(loadMoreBtn)

    // 61st and 80th cards should now be rendered
    expect(await screen.findByText('PARC-R1061')).toBeInTheDocument()
    expect(screen.getByText('PARC-R1080')).toBeInTheDocument()
    // Load more button should disappear once all are loaded
    expect(screen.queryByRole('button', { name: /Load more/i })).not.toBeInTheDocument()
  })

  it('selects New reports by default when awaiting triage count > 0 and displays badge count', async () => {
    vi.spyOn(domainModule, 'getRescueOperationsSummary').mockResolvedValue({
      total: 10,
      awaitingTriage: 3,
      inProgress: 2,
      resolved: 5,
      inField: 2,
      attended: 5,
      cancelled: 0,
    })

    const getRescueReportsSpy = vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue([
      {
        id: 'rep-new-1',
        org_id: 'org-1',
        report_number: 'PARC-R200',
        species: 'cat',
        chief_complaint: 'Stuck on roof',
        status: 'logged',
        location_area: 'Johar Town',
        created_at: new Date().toISOString(),
      } as any,
    ])

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    // Option 2 selects 'new' filter
    await waitFor(() => {
      expect(getRescueReportsSpy).toHaveBeenCalledWith(expect.anything(), 'org-1', 'new')
    })

    // Active pill should be New reports
    const newChip = screen.getByRole('button', { name: /New reports/i })
    expect(newChip).toHaveAttribute('aria-pressed', 'true')
    // Badge counter with 3 should be displayed
    expect(newChip).toHaveTextContent('3')

    // In progress chip should have counter 2
    const inProgressChip = screen.getByRole('button', { name: /In progress/i })
    expect(inProgressChip).toHaveTextContent('2')

    // All chip should NOT have a counter badge
    const allChip = screen.getByRole('button', { name: /^All$/i })
    expect(allChip.querySelector('.chip-counter')).toBeNull()
  })

  it('selects In progress by default when awaiting triage count is 0 and inField > 0', async () => {
    vi.spyOn(domainModule, 'getRescueOperationsSummary').mockResolvedValue({
      total: 10,
      awaitingTriage: 0,
      inProgress: 4,
      resolved: 6,
      inField: 4,
      attended: 6,
      cancelled: 0,
    })

    const getRescueReportsSpy = vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue(
      Array.from({ length: 4 }, (_, i) => ({
        id: `rep-inp-${i + 1}`,
        org_id: 'org-1',
        report_number: `PARC-R20${i + 1}`,
        species: 'dog',
        chief_complaint: 'En route with ambulance',
        status: 'dispatched',
        location_area: 'Gulberg III',
        created_at: new Date().toISOString(),
      })) as any,
    )

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    // Option 2 selects 'in_progress' filter
    await waitFor(() => {
      expect(getRescueReportsSpy).toHaveBeenCalledWith(expect.anything(), 'org-1', 'in_progress')
    })

    // Active pill should be In progress
    const inProgressChip = screen.getByRole('button', { name: /In progress/i })
    expect(inProgressChip).toHaveAttribute('aria-pressed', 'true')
    expect(inProgressChip).toHaveTextContent('4')

    // New reports chip has 0 count, so it should not render a counter badge
    const newChip = screen.getByRole('button', { name: /^New reports$/i })
    expect(newChip.querySelector('.chip-counter')).toBeNull()
  })

  it('selects In progress by default when awaiting triage is 0, inField is 0, but inProgress > 0 (attended in care)', async () => {
    vi.spyOn(domainModule, 'getRescueOperationsSummary').mockResolvedValue({
      total: 6,
      awaitingTriage: 0,
      inField: 0,
      inProgress: 6,
      resolved: 0,
      attended: 6,
      cancelled: 0,
    })

    const getRescueReportsSpy = vi.spyOn(domainModule, 'getRescueReports').mockResolvedValue(
      Array.from({ length: 6 }, (_, i) => ({
        id: `rep-care-${i + 1}`,
        org_id: 'org-1',
        report_number: `PARC-R30${i + 1}`,
        species: 'cat',
        chief_complaint: 'Under clinic care',
        status: 'attended',
        location_area: 'Model Town',
        created_at: new Date().toISOString(),
      })) as any,
    )

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(getRescueReportsSpy).toHaveBeenCalledWith(expect.anything(), 'org-1', 'in_progress')
    })

    const inProgressChip = screen.getByRole('button', { name: /In progress/i })
    expect(inProgressChip).toHaveAttribute('aria-pressed', 'true')
    expect(inProgressChip).toHaveTextContent('6')
  })

  it('keeps the top status chips and does not render a second stage chip row', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^New reports$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /In progress/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Completed$/i })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'In progress stage filter' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Accepted/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Dispatched/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Attended/i })).not.toBeInTheDocument()
  })

  it('selects In progress from the label without opening the stage picker', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^All$/i }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^All$/i })).toHaveAttribute('aria-pressed', 'true')
    })

    fireEvent.click(screen.getByRole('button', { name: /In progress/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^In progress/i })).toHaveAttribute('aria-pressed', 'true')
    })
    expect(screen.queryByRole('group', { name: 'In progress stages' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('PARC-R401')).toBeInTheDocument()
    expect(screen.getByText('PARC-R402')).toBeInTheDocument()
    expect(screen.getByText('PARC-R403')).toBeInTheDocument()
  })

  it('keeps the chevron inside one In progress pill', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    const label = screen.getByRole('button', { name: /^In progress/i })
    const toggle = screen.getByRole('button', { name: 'Open stage filter' })
    const pill = label.closest('.reports-stage-filter__control')

    expect(pill).toHaveClass('chip')
    expect(toggle.closest('.reports-stage-filter__control')).toBe(pill)
    expect(label).not.toHaveClass('chip')
    expect(toggle).not.toHaveClass('chip')
  })

  it('opens the In progress stage dropdown as a card on desktop', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open stage filter' }))

    const card = await screen.findByRole('group', { name: 'In progress stages' })
    expect(card).toHaveClass('reports-stage-filter__card')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Accepted' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Dispatched' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Attended' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('shows Clear filters only after an In progress stage is selected', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open stage filter' }))

    expect(await screen.findByRole('group', { name: 'In progress stages' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Dispatched' }))
    expect(await screen.findByRole('button', { name: 'Clear filters' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Dispatched' }))
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
    })
  })

  it('opens the In progress stage dropdown as a sheet on mobile', async () => {
    vi.spyOn(useIsMobileHook, 'useIsMobile').mockReturnValue(true)
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open stage filter' }))

    const sheet = await screen.findByRole('dialog')
    expect(sheet).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'In progress stages' })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Accepted' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Dispatched' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Attended' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('filters the loaded In progress list by one or more selected stages and labels the control', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    expect(screen.getByText('PARC-R402')).toBeInTheDocument()
    expect(screen.getByText('PARC-R403')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open stage filter' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Accepted' }))

    await waitFor(() => {
      expect(screen.getByText('PARC-R401')).toBeInTheDocument()
      expect(screen.queryByText('PARC-R402')).not.toBeInTheDocument()
      expect(screen.queryByText('PARC-R403')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /In progress \(Accepted\)/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Dispatched' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Attended' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Accepted' }))

    await waitFor(() => {
      expect(screen.queryByText('PARC-R401')).not.toBeInTheDocument()
      expect(screen.getByText('PARC-R402')).toBeInTheDocument()
      expect(screen.getByText('PARC-R403')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /In progress \(Dispatched, Attended\)/i })).toBeInTheDocument()
  })

  it('clears selected In progress stages with Clear filters', async () => {
    mockInProgressStageReports()

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByText('PARC-R401')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open stage filter' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Dispatched' }))

    await waitFor(() => {
      expect(screen.queryByText('PARC-R401')).not.toBeInTheDocument()
      expect(screen.getByText('PARC-R402')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    await waitFor(() => {
      expect(screen.getByText('PARC-R401')).toBeInTheDocument()
      expect(screen.getByText('PARC-R402')).toBeInTheDocument()
      expect(screen.getByText('PARC-R403')).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /In progress/i })).toHaveTextContent(/^In progress/)
    expect(screen.getByRole('button', { name: /In progress/i })).not.toHaveTextContent('Dispatched')
    expect(screen.getByRole('button', { name: /In progress/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('renders instantly from cache without loading skeletons when navigating back', () => {
    const cachedReports = [
      {
        id: 'rep-cached-1',
        org_id: 'org-1',
        report_number: 'PARC-CACHED-1',
        species: 'cat',
        chief_complaint: 'Previously cached report',
        status: 'logged',
        location_area: 'Defense Phase 5',
        created_at: new Date().toISOString(),
      } as any,
    ]

    setCachedReports('org-1', {
      reports: cachedReports,
      reportsByFilter: { all: cachedReports },
      summary: null,
      activeFilter: 'all',
      displayLimit: 60,
      searchQuery: '',
      lastFetchedAt: Date.now(),
    })

    // Mock network fetch to never resolve immediately
    vi.spyOn(domainModule, 'getRescueReports').mockImplementation(() => new Promise(() => {}))

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    // Cached report MUST be immediately present in the DOM (0ms) without waiting for fetch
    expect(screen.getByText('PARC-CACHED-1')).toBeInTheDocument()
    expect(screen.getByText(/Previously cached report/i)).toBeInTheDocument()
    // No skeletons should be rendered
    expect(document.querySelector('.skeleton')).toBeNull()
  })

  it('keeps one chip inset on the In progress pill and the same badge gap as New reports', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/features/reports/reports.css'), 'utf8')
    const control = css.match(/\.reports-stage-filter__control\s*\{([^}]+)\}/)?.[1] ?? ''
    const label = css.match(/\.reports-stage-filter__label\s*\{([^}]+)\}/)?.[1] ?? ''
    const toggle = css.match(/\.reports-stage-filter__toggle\s*\{[^}]*padding:[^}]+\}/)?.[0] ?? ''

    expect(control).toMatch(/padding:\s*0\.35rem 0\.85rem/)
    expect(label).toMatch(/padding:\s*0 0\.2rem 0 0;/)
    expect(label).not.toMatch(/padding:[^;]*0\.85rem/)
    expect(label).not.toMatch(/gap:/)
    expect(toggle).toMatch(/padding:\s*0 0 0 0\.2rem;/)
    expect(toggle).not.toMatch(/padding:[^;]*0\.7rem/)
  })
})

