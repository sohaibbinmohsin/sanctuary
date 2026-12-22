import { useCallback, useEffect, useState } from 'react'
import { MapPin, Phone, User, IdentificationCard, Check, X } from '@phosphor-icons/react'
import { supabase } from '@/shared/lib/supabase'
import { publicPhotoUrl } from '@/shared/lib/r2/upload'
import { ProofMedia } from '@/features/reports/components/ProofMedia'
import { Button } from '@/shared/ui/Button'
import {
  listOpenPublicReports,
  acceptPublicReport,
  declinePublicReport,
  type OpenPublicReport,
} from '@/features/reports/domain/publicBroadcast'

export type OpenRequestsSectionProps = {
  orgId: string
  serviceCities: string[]
  onAccepted?: (reportId: string) => void
}

export function OpenRequestsSection({
  orgId,
  serviceCities,
  onAccepted,
}: OpenRequestsSectionProps) {
  const [requests, setRequests] = useState<OpenPublicReport[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadRequests = useCallback(async () => {
    if (!orgId || serviceCities.length === 0) {
      setRequests([])
      return
    }
    try {
      const items = await listOpenPublicReports(orgId)
      setRequests(items)
    } catch {
      // Keep existing list on transient network error
    }
  }, [orgId, serviceCities])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  useEffect(() => {
    if (!orgId || serviceCities.length === 0) return
    if (typeof supabase?.channel !== 'function') return

    const channel = supabase
      .channel(`open-public-reports-${orgId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rescue_reports' },
        () => {
          void loadRequests()
        },
      )
      .subscribe()

    return () => {
      if (typeof supabase?.removeChannel === 'function') {
        void supabase.removeChannel(channel)
      }
    }
  }, [orgId, serviceCities.length, loadRequests])

  async function handleAccept(req: OpenPublicReport) {
    setBusyId(req.id)
    setNotice(null)
    try {
      const res = await acceptPublicReport(req.id, orgId)
      setRequests((prev) => prev.filter((item) => item.id !== req.id))
      if (res.claimed) {
        onAccepted?.(req.id)
      } else {
        setNotice('This report was already accepted by another organization.')
      }
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : 'Could not accept report.',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleDecline(req: OpenPublicReport) {
    setBusyId(req.id)
    setNotice(null)
    try {
      await declinePublicReport(req.id, orgId)
      setRequests((prev) => prev.filter((item) => item.id !== req.id))
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : 'Could not decline report.',
      )
    } finally {
      setBusyId(null)
    }
  }

  if (requests.length === 0 && !notice) return null

  return (
    <section
      aria-label="Open public rescue requests"
      className="panel stack"
      style={{ marginBottom: '1rem' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <p className="section-label" style={{ margin: 0 }}>
          Open Requests ({requests.length})
        </p>
        <span className="muted" style={{ fontSize: '0.8rem' }}>
          Matching {serviceCities.join(', ')}
        </span>
      </div>

      {notice ? (
        <p className="field__hint" style={{ color: 'var(--color-amber)', margin: 0 }}>
          {notice}
        </p>
      ) : null}

      <div className="stack">
        {requests.map((req) => {
          const firstPhoto = req.photos?.[0]?.r2_key
            ? publicPhotoUrl(req.photos[0].r2_key)
            : null
          const isBusy = busyId === req.id

          return (
            <article
              key={req.id}
              className="panel stack stack--tight"
              style={{ border: '1px solid var(--color-border)' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '0.75rem',
                }}
              >
                <div className="stack stack--tight" style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong className="font-mono">{req.report_number}</strong>
                    <span className="chip">{req.species}</span>
                    <span className="muted" style={{ fontSize: '0.85rem' }}>
                      {req.category === 'cruelty' ? 'Animal cruelty' : 'Injured/sick'}
                    </span>
                  </div>
                  <p style={{ margin: 0 }}>{req.chief_complaint}</p>
                  <div
                    className="muted"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      fontSize: '0.85rem',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <MapPin size={14} aria-hidden />
                      {req.location_area}, {req.city}
                    </span>
                    {req.reporter_name ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <User size={14} aria-hidden />
                        {req.reporter_name}
                      </span>
                    ) : null}
                    {req.reporter_phone ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Phone size={14} aria-hidden />
                        {req.reporter_phone}
                      </span>
                    ) : null}
                    {req.reporter_cnic ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <IdentificationCard size={14} aria-hidden />
                        {req.reporter_cnic}
                      </span>
                    ) : null}
                  </div>
                </div>

                {firstPhoto ? (
                  <ProofMedia
                    src={firstPhoto}
                    alt={`${req.report_number} preview`}
                    style={{
                      width: '4rem',
                      height: '4rem',
                      borderRadius: 'var(--radius-md)',
                      objectFit: 'cover',
                    }}
                  />
                ) : null}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void handleDecline(req)}
                >
                  <X size={14} weight="bold" aria-hidden />
                  <span>Decline</span>
                </Button>
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void handleAccept(req)}
                >
                  <Check size={14} weight="bold" aria-hidden />
                  <span>Accept</span>
                </Button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
