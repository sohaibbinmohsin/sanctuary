import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ReportFactsGrid } from '@/features/reports/components/ReportFactsGrid'

const mockDb = {
  getAll: vi.fn().mockResolvedValue([]),
  execute: vi.fn().mockResolvedValue({}),
}

vi.mock('@/shared/hooks/useDb', () => ({ useDb: () => mockDb }))
vi.mock('@/features/photos/domain/photos', () => ({
  getLocalPhoto: vi.fn().mockResolvedValue(null),
}))

describe('ReportFactsGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('opens full-screen photo viewer when clicking a report photo thumbnail and closes on Escape or Close button', async () => {
    mockDb.getAll.mockResolvedValue([
      {
        id: 'rp-1',
        org_id: 'org-1',
        report_id: 'rep-1',
        r2_key: 'https://cdn.example.com/org-1/reports/rep-1/rp-1.jpg',
        local_only: 0,
        upload_state: 'uploaded',
        created_at: '2026-12-16T05:00:00Z',
      },
      {
        id: 'rp-2',
        org_id: 'org-1',
        report_id: 'rep-1',
        r2_key: 'https://cdn.example.com/org-1/reports/rep-1/rp-2.jpg',
        local_only: 0,
        upload_state: 'uploaded',
        created_at: '2026-12-16T05:01:00Z',
      },
    ])

    render(
      <ReportFactsGrid
        report={{
          id: 'rep-1',
          org_id: 'org-1',
          report_number: 'PARC-R105',
          category: 'emergency',
          species: 'dog',
          chief_complaint: 'Injured leg',
          status: 'logged',
          created_at: '2026-12-16T05:00:00Z',
        } as any}
      />,
    )

    const thumb1 = await screen.findByRole('button', { name: 'View proof photo 1' })
    fireEvent.click(thumb1)

    const dialog = await screen.findByRole('dialog', { name: 'Report photo preview' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('1 of 2')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('2 of 2')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Report photo preview' })).not.toBeInTheDocument()
  })

  it('plays stored video proof when the thumbnail URL cannot be decoded as an image', async () => {
    mockDb.getAll.mockResolvedValue([
      {
        id: 'rp-video',
        org_id: 'org-1',
        report_id: 'rep-video',
        r2_key: 'https://cdn.example.com/public/reports/draft/video.jpg',
        local_only: 0,
        upload_state: 'uploaded',
        created_at: '2026-12-22T13:31:00Z',
      },
    ])

    render(
      <ReportFactsGrid
        report={{
          id: 'rep-video',
          org_id: 'org-1',
          report_number: 'PUB-R137',
          category: 'emergency',
          species: 'dog',
          chief_complaint: 'Injured',
          status: 'logged',
          created_at: '2026-12-22T13:31:00Z',
        } as any}
      />,
    )

    const thumb = await screen.findByRole('button', { name: 'View proof photo 1' })
    const img = thumb.querySelector('img')
    expect(img).not.toBeNull()
    fireEvent.error(img!)
    fireEvent.error(img!)

    const video = await screen.findByLabelText('Proof photo 1')
    expect(video.tagName).toBe('VIDEO')
    expect(video.getAttribute('src')).toContain('https://cdn.example.com/public/reports/draft/video.jpg')

    fireEvent.click(thumb)
    const dialog = await screen.findByRole('dialog', { name: 'Report photo preview' })
    const player = dialog.querySelector('video')
    expect(player).not.toBeNull()
    expect(player).toHaveAttribute('controls')
    expect(player).toHaveAttribute('src', 'https://cdn.example.com/public/reports/draft/video.jpg')
  })
})
