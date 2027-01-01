import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Heart } from '@phosphor-icons/react'
import { PageHeader } from '@/shared/ui/PageHeader'
import { EmptyState } from '@/shared/ui/EmptyState'
import { listLossReports, type LossReport } from '@/features/reports/domain/lossReports'
import { useLossReportAccess } from '@/features/reports/hooks/useLossReportAccess'
import '@/features/reports/reports.css'

export function LossReportsListScreen() {
  const { allowed, loading: accessLoading } = useLossReportAccess()
  const [reports, setReports] = useState<LossReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (accessLoading || !allowed) return
    let mounted = true
    void listLossReports()
      .then((rows) => {
        if (mounted) setReports(rows)
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load loss reports.')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [accessLoading, allowed])

  if (accessLoading) {
    return (
      <section className="screen">
        <PageHeader title="Loss reports" backTo="/reports" backLabel="Reports" />
        <p>Loading loss reports…</p>
      </section>
    )
  }

  if (!allowed) {
    return <Navigate to="/reports" replace />
  }

  return (
    <section className={loading || reports.length > 0 ? 'screen' : 'screen screen--empty'}>
      <PageHeader
        title="Loss reports"
        subtitle="Private notes shared after an animal has died"
        backTo="/reports"
        backLabel="Reports"
      />
      {error ? <p className="public-report__error">{error}</p> : null}
      {loading ? <p>Loading loss reports…</p> : null}
      {!loading && reports.length === 0 ? (
        <EmptyState
          icon={<Heart size={28} weight="duotone" />}
          title="No loss reports yet"
          body="When someone shares a loss at /report/loss, it will appear here for staff."
        />
      ) : null}
      <ul className="loss-staff-list">
        {reports.map((report) => (
          <li key={report.id}>
            <Link to={`/reports/loss/${report.id}`} className="loss-staff-list__item">
              <strong>{report.report_number}</strong>
              <span>
                {[report.location_area, report.location_landmark, report.city].filter(Boolean).join(', ') ||
                  report.place_text ||
                  'Place not typed'}
              </span>
              <span>{new Date(report.created_at).toLocaleString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
