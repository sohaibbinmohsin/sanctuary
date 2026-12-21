import { useEffect } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { SanctuaryFooter } from '@/shared/ui/SanctuaryFooter'
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_WHATSAPP_HREF,
  LEGAL_WHATSAPP_LABEL,
  type LegalDocument,
} from '@/features/legal/legalCopy'
import '@/features/legal/legal.css'

type LegalDocumentScreenProps = {
  document: LegalDocument
  currentPath: '/privacy' | '/terms'
}

function renderParagraph(text: string) {
  const email = LEGAL_CONTACT_EMAIL
  const phone = LEGAL_WHATSAPP_LABEL
  if (!text.includes(email) && !text.includes(phone)) {
    return text
  }

  const parts = text.split(new RegExp(`(${email}|${phone})`, 'g'))
  return parts.map((part, index) => {
    if (part === email) {
      return (
        <a key={`${part}-${index}`} href={`mailto:${email}`}>
          {email}
        </a>
      )
    }
    if (part === phone) {
      return (
        <a
          key={`${part}-${index}`}
          href={LEGAL_WHATSAPP_HREF}
          target="_blank"
          rel="noopener noreferrer"
        >
          {phone}
        </a>
      )
    }
    return part
  })
}

export function LegalDocumentScreen({ document, currentPath }: LegalDocumentScreenProps) {
  useEffect(() => {
    const previousTitle = window.document.title
    window.document.title = `Sanctuary | ${document.title}`
    return () => {
      window.document.title = previousTitle
    }
  }, [document.title])

  return (
    <div className="legal-page">
      <header className="legal-page__header">
        <div className="legal-page__header-inner">
          <Link to="/" className="legal-page__brand" aria-label="Sanctuary Home">
            <img src="/sanctuary-logo.svg" alt="" width={40} height={40} />
            <span className="legal-page__brand-name">Sanctuary</span>
          </Link>
          <nav className="legal-page__nav" aria-label="Legal">
            <NavLink to="/privacy" aria-current={currentPath === '/privacy' ? 'page' : undefined}>
              Privacy policy
            </NavLink>
            <NavLink to="/terms" aria-current={currentPath === '/terms' ? 'page' : undefined}>
              Terms of use
            </NavLink>
            <Link to="/report">Report a case</Link>
          </nav>
        </div>
      </header>

      <main className="legal-page__main">
        <article className="legal-page__article">
          <p className="legal-page__kicker">Last updated {document.updated}</p>
          <h1>{document.title}</h1>
          {document.intro.map((paragraph) => (
            <p key={paragraph}>{renderParagraph(paragraph)}</p>
          ))}
          {document.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{renderParagraph(paragraph)}</p>
              ))}
              {section.bullets ? (
                <ul>
                  {section.bullets.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      </main>

      <SanctuaryFooter />
    </div>
  )
}
