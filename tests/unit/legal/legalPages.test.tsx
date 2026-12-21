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

  it('links to the terms page and the report form', () => {
    renderPage(<PrivacyScreen />)
    expect(screen.getAllByRole('link', { name: /terms of use/i }).some((link) => link.getAttribute('href') === '/terms')).toBe(true)
    expect(screen.getByRole('link', { name: /report a case/i })).toHaveAttribute('href', '/report')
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
