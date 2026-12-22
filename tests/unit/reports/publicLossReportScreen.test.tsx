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

  function chooseWhenFound() {
    fireEvent.click(screen.getByLabelText(/when was the animal found/i))
    fireEvent.click(screen.getByRole('button', { name: /^today$/i }))
    fireEvent.click(screen.getByRole('button', { name: /set date and time/i }))
  }

  it('shows sympathetic copy that is not limited to cats', () => {
    renderForm()
    expect(screen.getByRole('heading', { name: /we're sorry for your loss/i })).toBeInTheDocument()
    expect(screen.getByText(/if an animal has died/i)).toBeInTheDocument()
    expect(screen.queryByText(/your notes stay private/i)).not.toBeInTheDocument()
    const subtitle = screen.getByText(/if an animal has died/i).textContent ?? ''
    expect(subtitle.indexOf('If this helps stop an outbreak')).toBeGreaterThan(-1)
    expect(subtitle.indexOf('We will not publish your name or phone number.')).toBeGreaterThan(
      subtitle.indexOf('If this helps stop an outbreak'),
    )
    expect(screen.queryByText(/any animal is welcome/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/only cats/i)).not.toBeInTheDocument()
  })

  it('keeps privacy and terms off the intro', () => {
    renderForm()
    expect(screen.queryByRole('link', { name: /privacy/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /terms/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/by submitting, you agree/i)).not.toBeInTheDocument()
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

  it('opens a branded date and time picker when the when field is tapped', () => {
    renderForm()
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    const when = screen.getByLabelText(/when was the animal found/i)
    expect(when).not.toHaveAttribute('type', 'datetime-local')
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull()

    fireEvent.click(when)

    const picker = screen.getByRole('dialog', { name: /choose date and time/i })
    expect(picker).toHaveClass('loss-datetime')
    expect(screen.getByRole('button', { name: /set date and time/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next hour/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next minute/i })).toBeInTheDocument()
    expect(picker.querySelector('select')).toBeNull()
    expect(screen.getAllByRole('button', { name: /record a voice note/i }).length).toBeGreaterThanOrEqual(2)
  })

  it('lets people set the found date and time from the branded picker', () => {
    renderForm()
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    chooseWhenFound()

    expect(screen.queryByRole('dialog', { name: /choose date and time/i })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/when was the animal found/i).textContent).toMatch(/\d/)
  })

  it('offers typed and audio answers for place, when, and each question', () => {
    renderForm()
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    expect(screen.getByLabelText(/where was the animal found/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /use current location/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/city/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/area or neighborhood/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/landmark or street/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/when was the animal found/i)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /record/i }).length).toBeGreaterThanOrEqual(2)

    fireEvent.change(screen.getByLabelText(/where was the animal found/i), {
      target: { value: 'Near the park gate' },
    })
    fireEvent.change(screen.getByLabelText(/area or neighborhood/i), {
      target: { value: 'Clifton' },
    })
    fireEvent.change(screen.getByLabelText(/landmark or street/i), {
      target: { value: 'Opposite the bakery' },
    })
    chooseWhenFound()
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
    fireEvent.change(screen.getByLabelText(/area or neighborhood/i), {
      target: { value: 'Clifton' },
    })
    chooseWhenFound()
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

    expect(
      screen.queryByRole('checkbox', {
        name: /share these details with vets and researchers/i,
      }),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText(/will not publish/i).length).toBeGreaterThan(0)

    const submit = screen.getByRole('button', { name: /^submit$/i })
    expect(submit).toBeInTheDocument()
    expect(submit.querySelector('svg')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /send privately/i })).not.toBeInTheDocument()

    expect(screen.getByText(/by submitting, you agree to the/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /terms of use/i })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: /privacy policy/i })).toHaveAttribute('href', '/privacy')
  })

  async function fillAndSubmit() {
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const photo = new File(['img'], 'found.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    fireEvent.change(screen.getByLabelText(/where was the animal found/i), {
      target: { value: 'Near the park gate' },
    })
    fireEvent.change(screen.getByLabelText(/area or neighborhood/i), {
      target: { value: 'Clifton' },
    })
    chooseWhenFound()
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

    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Amina Khan' } })
    fireEvent.change(screen.getByLabelText(/^phone$/i), { target: { value: '03001234567' } })
    fireEvent.change(screen.getByLabelText(/^cnic$/i), { target: { value: '4210112345671' } })
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }))
  }

  it('submits the contact step without a sharing checkbox', async () => {
    renderForm()
    await fillAndSubmit()

    expect(await screen.findByRole('heading', { name: /we're sorry for your loss/i })).toBeInTheDocument()
    expect(screen.queryByText(/please acknowledge/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Received')).not.toBeInTheDocument()
  })

  it('shows a confirmation card on the form without a loss ID after submit', async () => {
    renderForm()
    await fillAndSubmit()

    const card = await screen.findByRole('status')
    expect(card).toHaveTextContent(/thank you for telling us/i)
    expect(card).toHaveTextContent(/we're sorry for your loss/i)
    expect(card).toHaveTextContent(/vets and researchers/i)
    expect(card).toHaveTextContent(/outbreak|other animals/i)
    expect(screen.getByRole('link', { name: /return home/i })).toHaveAttribute('href', '/')
    expect(screen.queryByText(/LOSS-R/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Received')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/your name/i)).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
