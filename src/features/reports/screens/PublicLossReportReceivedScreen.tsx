import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '@/shared/lib/supabase'
import { toPublicLossReportView, type PublicLossReportView } from '@/features/reports/domain/lossReportPrivacy'
import { useLossReportSeo } from '@/features/reports/domain/reportSeo'
import { SanctuaryFooter } from '@/shared/ui/SanctuaryFooter'
import '@/features/reports/publicReport.css'
import '@/features/reports/lossReport.css'

export function PublicLossReportReceivedScreen() {
  useLossReportSeo()
  const { reportNumber } = useParams<{ reportNumber: string }>()
  const [view, setView] = useState<PublicLossReportView | null>(null)

  useEffect(() => {
    let mounted = true
    async function load() {
      if (!reportNumber) return
      try {
        const cached = localStorage.getItem(`sanctuary_loss_report_${reportNumber}`)
        if (cached) {
          const parsed = JSON.parse(cached) as Record<string, unknown>
          if (mounted) {
            setView(
              toPublicLossReportView({
                report_number: String(parsed.report_number ?? reportNumber),
                created_at: (parsed.created_at as string | null) ?? null,
                city: (parsed.city as string | null) ?? null,
                location_area: (parsed.location_area as string | null) ?? null,
                found_at: (parsed.found_at as string | null) ?? null,
              }),
            )
          }
        }
      } catch {}

      try {
        const { data } = await supabase.rpc('get_public_loss_report_by_number', {
          p_report_number: reportNumber,
        })
        if (data && mounted) {
          setView(toPublicLossReportView(data as Record<string, string | null>))
        }
      } catch {}
    }
    void load()
    return () => {
      mounted = false
    }
  }, [reportNumber])

  return (
    <div className="public-track-page">
      <header className="public-track-page__header">
        <div className="public-track-page__header-inner">
          <Link to="/" className="public-track-page__brand" aria-label="Sanctuary Home">
            <img src="/sanctuary-logo.svg" alt="" width={32} height={32} />
            <span>Sanctuary</span>
          </Link>
        </div>
      </header>
      <main className="public-track-page__main">
        <div className="public-track-page__container">
          <div className="public-track-card">
            <div className="public-track">
              <h1 className="public-report__title">We're sorry for your loss</h1>
              <p className="public-report__subtitle">
                Thank you for telling us. We have received your note
                {reportNumber ? ` as ${reportNumber}` : ''}. Contact details and voice notes
                stay with staff. We will not publish your name or phone number.
              </p>
              {view?.locationArea ? (
                <p className="loss-report__received-place">Place shared: {view.locationArea}</p>
              ) : null}
              <div className="public-track__actions-row">
                <Link to="/" className="public-track__btn public-track__btn--primary">
                  Return home
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <SanctuaryFooter />
    </div>
  )
}
