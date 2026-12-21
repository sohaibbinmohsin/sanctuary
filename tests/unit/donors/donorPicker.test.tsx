import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DonorPicker } from '@/features/donors/components/DonorPicker'
import { searchDonors } from '@/features/donors/domain/donors'

vi.mock('@/features/donors/domain/donors', () => ({
  searchDonors: vi.fn(async () => []),
}))

describe('DonorPicker', () => {
  beforeEach(() => {
    vi.mocked(searchDonors).mockReset()
    vi.mocked(searchDonors).mockResolvedValue([])
  })

  it('shows empty search copy when nothing matches', async () => {
    render(
      <DonorPicker
        db={{} as never}
        orgId="org-1"
        donorId=""
        donorLabel=""
        onPick={() => undefined}
        onClear={() => undefined}
      />,
    )
    fireEvent.change(screen.getByLabelText('Search donor to link'), {
      target: { value: 'Nobody' },
    })
    expect(
      await screen.findByText('No donors match that search.'),
    ).toBeInTheDocument()
  })

  it('clears options and stops searching when searchDonors rejects', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.mocked(searchDonors).mockRejectedValue(new Error('search failed'))
    render(
      <DonorPicker
        db={{} as never}
        orgId="org-1"
        donorId=""
        donorLabel=""
        onPick={() => undefined}
        onClear={() => undefined}
      />,
    )
    fireEvent.change(screen.getByLabelText('Search donor to link'), {
      target: { value: 'Member' },
    })
    expect(
      await screen.findByText('No donors match that search.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
