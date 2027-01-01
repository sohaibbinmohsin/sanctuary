import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { PublicReportScreen } from '@/features/reports/screens/PublicReportScreen'

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => ({
    execute: vi.fn(),
    getAll: vi.fn().mockResolvedValue([]),
    get: vi.fn().mockResolvedValue(null),
    getOptional: vi.fn().mockResolvedValue(null),
  }),
}))

describe('PublicReportScreen double submit', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    fetchMock.mockReset()
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => {
            resolve({
              ok: true,
              json: async () => ({ id: 'rep-1', reportNumber: 'PUB-R9001' }),
            })
          }, 40)
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('creates only one public report when submit is clicked twice', async () => {
    render(
      <MemoryRouter initialEntries={['/report']}>
        <Routes>
          <Route path="/report" element={<PublicReportScreen minSubmissionDurationMs={0} />} />
          <Route path="/report/track/:reportNumber" element={<div>Track</div>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: /Enter location manually/i }))
    fireEvent.change(screen.getByLabelText(/Area or Neighborhood/i), {
      target: { value: 'Garden Town' },
    })
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(fileInput, {
      target: { files: [new File(['img'], 'rescue.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: /Continue to Contact/i }))

    fireEvent.change(screen.getByLabelText(/Mobile phone/i), { target: { value: '0300 0000000' } })
    fireEvent.change(screen.getByLabelText(/Your name/i), { target: { value: 'Reporter A' } })
    fireEvent.change(screen.getByLabelText(/CNIC/i), { target: { value: '00000-0000000-0' } })

    const form = screen.getByRole('button', { name: /Submit Emergency Report/i }).closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form!)
    fireEvent.submit(form!)

    await waitFor(() => {
      expect(screen.getByText('Track')).toBeInTheDocument()
    })

    const submitCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('submit-public-report'),
    )
    expect(submitCalls).toHaveLength(1)
  })
})
