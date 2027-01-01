import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect } from 'vitest'
import { PrivacyScreen } from '@/features/legal/screens/PrivacyScreen'
import { TermsScreen } from '@/features/legal/screens/TermsScreen'
import {
  PRIVACY_POLICY,
  TERMS_OF_USE,
} from '@/features/legal/legalCopy'

function renderPage(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('PrivacyScreen', () => {
  it('covers Report a case collection, visibility, storage links, retention, and contact', () => {
    renderPage(<PrivacyScreen />)

    expect(screen.getByRole('heading', { level: 1, name: /privacy policy/i })).toBeInTheDocument()
    expect(screen.getAllByText(/The Mohsin Project/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Sanctuary/).length).toBeGreaterThan(0)

    const body = document.body.textContent || ''
    expect(body).toMatch(/name/i)
    expect(body).toMatch(/phone/i)
    expect(body).toMatch(/CNIC/)
    expect(body).toMatch(/photos/i)
    expect(body).toMatch(/location/i)
    expect(body).toMatch(/notes/i)
    expect(body).toMatch(/opened by link|open(?:ed)? by (?:anyone who has )?the link/i)
    expect(body).toMatch(/keep/i)
    expect(
      screen
        .getAllByRole('link', { name: /hello@themohsinproject\.org/i })
        .some((link) => link.getAttribute('href') === 'mailto:hello@themohsinproject.org'),
    ).toBe(true)
  })

  it('covers the loss form at /report/loss, including media, place, time, questions, and outbreak sharing', () => {
    renderPage(<PrivacyScreen />)
    const body = document.body.textContent || ''
    expect(body).toMatch(/\/report\/loss|loss form|We're sorry for your loss/i)
    expect(body).toMatch(/photos/i)
    expect(body).toMatch(/videos/i)
    expect(body).toMatch(/audio/i)
    expect(body).toMatch(/place/i)
    expect(body).toMatch(/time|when the animal was found/i)
    expect(body).toMatch(/what the animal ate/i)
    expect(body).toMatch(/medicine, dewormer, or vaccine/i)
    expect(body).toMatch(/new food, treat, water, or litter/i)
    expect(body).toMatch(/other animals/i)
    expect(body).toMatch(/vets and researchers/i)
    expect(body).toMatch(/will not publish (your|the reporter's) name or phone/i)
    expect(body).toMatch(/CNIC/)
    expect(body).toMatch(/notes/i)
  })

  it('keeps legal links in the footer and leaves the header as the logo only', () => {
    const { container } = renderPage(<PrivacyScreen />)
    const header = container.querySelector('.legal-page__header')
    expect(header).not.toBeNull()
    expect(header?.querySelector('a[href="/privacy"]')).toBeNull()
    expect(header?.querySelector('a[href="/terms"]')).toBeNull()
    expect(header?.querySelector('a[href="/report"]')).toBeNull()
    expect(header?.querySelector('a[aria-label="Sanctuary Home"]')).not.toBeNull()
    expect(screen.getAllByRole('link', { name: /terms of use/i }).some((link) => link.getAttribute('href') === '/terms')).toBe(true)
  })

  it('contains strictly zero em-dashes', () => {
    const { container } = renderPage(<PrivacyScreen />)
    const text = container.textContent || ''
    expect(text).not.toContain('\u2014')
    expect(text).not.toContain('--')
  })
})

describe('TermsScreen', () => {
  it('states that a report is a request for help, bans false reports, and allows partner sharing', () => {
    renderPage(<TermsScreen />)

    expect(screen.getByRole('heading', { level: 1, name: /terms of use/i })).toBeInTheDocument()
    const body = document.body.textContent || ''
    expect(body).toMatch(/request for help/i)
    expect(body).toMatch(/not a guarantee/i)
    expect(body).toMatch(/false reports/i)
    expect(body).toMatch(/responding partners/i)
    expect(screen.getAllByText(/The Mohsin Project/).length).toBeGreaterThan(0)
  })

  it('covers the loss form and outbreak sharing with vets and researchers', () => {
    renderPage(<TermsScreen />)
    const body = document.body.textContent || ''
    expect(body).toMatch(/\/report\/loss|loss form|We're sorry for your loss/i)
    expect(body).toMatch(/photos/i)
    expect(body).toMatch(/videos/i)
    expect(body).toMatch(/audio/i)
    expect(body).toMatch(/vets and researchers/i)
    expect(body).toMatch(/will not publish (your|the reporter's) name or phone/i)
    expect(body).toMatch(/false reports/i)
    expect(body).toMatch(/request for help/i)
  })

  it('links to the privacy page', () => {
    renderPage(<TermsScreen />)
    expect(screen.getAllByRole('link', { name: /privacy policy/i }).some((link) => link.getAttribute('href') === '/privacy')).toBe(true)
  })

  it('contains strictly zero em-dashes', () => {
    const { container } = renderPage(<TermsScreen />)
    const text = container.textContent || ''
    expect(text).not.toContain('\u2014')
    expect(text).not.toContain('--')
  })
})

describe('legal copy', () => {
  it('does not invent a separate legal entity beyond The Mohsin Project and Sanctuary', () => {
    const combined = `${PRIVACY_POLICY.title} ${PRIVACY_POLICY.intro.join(' ')} ${PRIVACY_POLICY.sections.map((s) => s.paragraphs.join(' ')).join(' ')} ${TERMS_OF_USE.intro.join(' ')} ${TERMS_OF_USE.sections.map((s) => s.paragraphs.join(' ')).join(' ')}`
    expect(combined).toMatch(/The Mohsin Project/)
    expect(combined).toMatch(/Sanctuary/)
    expect(combined).not.toMatch(/Ltd|LLC|Inc\.|Pvt|Private Limited|GmbH/i)
  })
})
