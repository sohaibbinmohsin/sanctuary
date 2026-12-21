import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, beforeEach } from 'vitest'
import { PublicLossReportScreen } from '@/features/reports/screens/PublicLossReportScreen'

describe('PublicLossReportScreen', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  function renderForm() {
    return render(
      <MemoryRouter initialEntries={['/report/loss']}>
        <Routes>
          <Route path="/report/loss" element={<PublicLossReportScreen minSubmissionDurationMs={0} />} />
          <Route path="/report/loss/received/:reportNumber" element={<div>Received</div>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('shows sympathetic copy that is not limited to cats', () => {
    renderForm()
    expect(screen.getByRole('heading', { name: /we're sorry for your loss/i })).toBeInTheDocument()
    expect(screen.getByText(/if an animal has died/i)).toBeInTheDocument()
    expect(screen.getByText(/your notes stay private/i)).toBeInTheDocument()
    expect(screen.queryByText(/any animal is welcome/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/only cats/i)).not.toBeInTheDocument()
  })

  it('lets people add photos or videos and requires at least one media file', () => {
    renderForm()
    expect(screen.getAllByText(/photo or video/i).length).toBeGreaterThan(0)
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(fileInput.accept).toMatch(/image/)
    expect(fileInput.accept).toMatch(/video/)
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByText('Please add at least one photo or video.')).toBeInTheDocument()
  })

  it('offers typed and audio answers for place, when, and each question', () => {
    renderForm()
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    expect(screen.getByLabelText(/where was the animal found/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/when was the animal found/i)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /record/i }).length).toBeGreaterThanOrEqual(2)

    fireEvent.change(screen.getByLabelText(/where was the animal found/i), {
      target: { value: 'Near the park gate' },
    })
    fireEvent.change(screen.getByLabelText(/when was the animal found/i), {
      target: { value: '2026-12-20T09:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    expect(screen.getByLabelText(/what did the animal eat/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/medicine, dewormer, or vaccine/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/new food, treat, water, or litter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/other animals/i)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /record/i }).length).toBeGreaterThanOrEqual(4)

    fireEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByText(/what the animal ate/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/your name/i)).not.toBeInTheDocument()
  })

  it('uses a Submit button with a lock icon on the contact step', () => {
    renderForm()
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    fireEvent.change(screen.getByLabelText(/where was the animal found/i), {
      target: { value: 'Near the park gate' },
    })
    fireEvent.change(screen.getByLabelText(/when was the animal found/i), {
      target: { value: '2026-12-20T09:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    fireEvent.change(screen.getByLabelText(/what did the animal eat/i), {
      target: { value: 'Homemade rice' },
    })
    fireEvent.change(screen.getByLabelText(/medicine, dewormer, or vaccine/i), {
      target: { value: 'None recently' },
    })
    fireEvent.change(screen.getByLabelText(/new food, treat, water, or litter/i), {
      target: { value: 'No changes' },
    })
    fireEvent.change(screen.getByLabelText(/other animals/i), {
      target: { value: 'No other animals are sick' },
    })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    const submit = screen.getByRole('button', { name: /^submit$/i })
    expect(submit).toBeInTheDocument()
    expect(submit.querySelector('svg')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /send privately/i })).not.toBeInTheDocument()
  })
})
