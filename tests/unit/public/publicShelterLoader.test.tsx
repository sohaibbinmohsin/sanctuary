import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PublicShelterScreen } from '@/features/public/screens/PublicShelterScreen'
import { fetchPublicShelter } from '@/features/public/api/fetchPublicShelter'

vi.mock('@/features/public/api/fetchPublicShelter', () => ({
  fetchPublicShelter: vi.fn(() => new Promise(() => {})),
}))

describe('PublicShelterScreen loader', () => {
  it('shows a generic loading label while shelter data is pending', () => {
    render(
      <MemoryRouter initialEntries={['/coco-cares']}>
        <Routes>
          <Route path="/:slug" element={<PublicShelterScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(fetchPublicShelter).toHaveBeenCalledWith('coco-cares')
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByText(/shelter page/i)).not.toBeInTheDocument()
  })
})
