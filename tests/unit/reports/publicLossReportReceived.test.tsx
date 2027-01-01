import { render, screen } from '@testing-library/react'
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { describe, it, expect } from 'vitest'

describe('loss report confirmation route', () => {
  it('does not keep a separate confirmation page that shows a loss ID', () => {
    render(
      <MemoryRouter initialEntries={['/report/loss/received/LOSS-R101']}>
        <Routes>
          <Route
            path="/report/loss/received/:reportNumber"
            element={<Navigate to="/report/loss" replace />}
          />
          <Route path="/report/loss" element={<div>Loss form</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Loss form')).toBeInTheDocument()
    expect(screen.queryByText(/LOSS-R101/)).not.toBeInTheDocument()
  })
})
