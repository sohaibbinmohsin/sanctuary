import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { OpenRequestsSection } from '@/features/reports/components/OpenRequestsSection'
import * as broadcastModule from '@/features/reports/domain/publicBroadcast'

describe('OpenRequestsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders open requests with reporter details and handles Accept, already_claimed, and Decline', async () => {
    const onAccepted = vi.fn()
    vi.spyOn(broadcastModule, 'listOpenPublicReports').mockResolvedValue([
      {
        id: 'req-1',
        report_number: 'PUB-R101',
        category: 'emergency',
        species: 'Dog',
        chief_complaint: 'Hit by car',
        status: 'logged',
        location_area: 'Gulberg III',
        location_landmark: 'Near Main Market',
        city: 'Lahore',
        latitude: null,
        longitude: null,
        life_stage: 'adult',
        reporter_name: 'Usman Ali',
        reporter_phone: '0300 1234567',
        reporter_cnic: '42101-1234567-1',
        animal_count: 1,
        group_breakdown: null,
        stage_logged_at: '2026-12-16T07:00:00Z',
        created_at: '2026-12-16T07:00:00Z',
        photos: [],
      },
      {
        id: 'req-2',
        report_number: 'PUB-R102',
        category: 'cruelty',
        species: 'Cat',
        chief_complaint: 'Trapped on roof',
        status: 'logged',
        location_area: 'DHA Phase 5',
        location_landmark: null,
        city: 'Lahore',
        latitude: null,
        longitude: null,
        life_stage: 'child',
        reporter_name: 'Sara Khan',
        reporter_phone: '0321 9876543',
        reporter_cnic: '35202-7654321-2',
        animal_count: 1,
        group_breakdown: null,
        stage_logged_at: '2026-12-16T07:05:00Z',
        created_at: '2026-12-16T07:05:00Z',
        photos: [],
      },
    ])
    const acceptSpy = vi
      .spyOn(broadcastModule, 'acceptPublicReport')
      .mockResolvedValueOnce({ claimed: false, reason: 'already_claimed' })
    const declineSpy = vi
      .spyOn(broadcastModule, 'declinePublicReport')
      .mockResolvedValue({ declined: true })

    render(
      <OpenRequestsSection
        orgId="org-1"
        serviceCities={['Lahore']}
        onAccepted={onAccepted}
      />,
    )

    expect(await screen.findByText('PUB-R101')).toBeInTheDocument()
    expect(screen.getByText(/Usman Ali/)).toBeInTheDocument()
    expect(screen.getByText(/0300 1234567/)).toBeInTheDocument()
    expect(screen.getByText(/42101-1234567-1/)).toBeInTheDocument()

    // Accept req-1 -> already claimed
    const acceptButtons = screen.getAllByRole('button', { name: 'Accept' })
    fireEvent.click(acceptButtons[0])

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith('req-1', 'org-1')
    })
    expect(
      await screen.findByText(/already accepted by another organization/i),
    ).toBeInTheDocument()
    expect(screen.queryByText('PUB-R101')).not.toBeInTheDocument()
    expect(onAccepted).not.toHaveBeenCalled()

    // Decline req-2
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    await waitFor(() => {
      expect(declineSpy).toHaveBeenCalledWith('req-2', 'org-1')
    })
    expect(screen.queryByText('PUB-R102')).not.toBeInTheDocument()
  })
})
