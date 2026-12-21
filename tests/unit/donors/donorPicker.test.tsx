import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { DonorPicker } from '@/features/donors/components/DonorPicker'

vi.mock('@/features/donors/domain/donors', () => ({
  searchDonors: vi.fn(async () => []),
}))

describe('DonorPicker', () => {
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
})
