import type { RescueReport } from '@/features/reports/domain/rescueReports'

export type CasePdfLinkedAnimal = {
  shelter_code: string
  name?: string | null
  species: string
  status_label?: string | null
}

export type CasePdfPhoto = {
  id: string
  dataUrl: string | null
}

export type CasePdfTemplateProps = {
  report: RescueReport
  orgName: string
  logoDataUrl?: string | null
  linkedAnimal?: CasePdfLinkedAnimal | null
  linkedAnimals?: CasePdfLinkedAnimal[]
  photos: CasePdfPhoto[]
  exportedAt: string
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

export function formatPdfField(value?: string | null): string {
  if (!value) return '—'
  return value
    .replace(/_/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) =>
      word.toLowerCase() === 'doa'
        ? 'DOA'
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ')
}

export function formatPdfDisposition(value?: string | null): string {
  if (!value) return '—'
  if (value === 'admitted_shelter') return 'Admitted'
  return formatPdfField(value)
}

export function formatGroupBreakdown(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      const parts = parsed
        .map((p: { count?: number; lifeStage?: string; species?: string }) => {
          const count = p.count || 1
          const stage = p.lifeStage
            ? p.lifeStage === 'adult'
              ? 'Adult'
              : 'Child'
            : ''
          const sp = p.species
            ? p.species.charAt(0).toUpperCase() + p.species.slice(1)
            : ''
          return [count, stage, sp].filter(Boolean).join(' ')
        })
        .filter(Boolean)
      return parts.length > 0 ? parts.join(' · ') : null
    }
  } catch {
    // Non-JSON text fallback
  }
  return raw
}

export function CasePdfTemplate({
  report,
  orgName,
  logoDataUrl,
  linkedAnimal,
  linkedAnimals,
  photos,
  exportedAt,
}: CasePdfTemplateProps) {
  const allLinkedAnimals =
    linkedAnimals && linkedAnimals.length > 0
      ? linkedAnimals
      : linkedAnimal
        ? [linkedAnimal]
        : []
  const groupSummary = formatGroupBreakdown(report.group_breakdown)
  const isWalkIn = report.intake_source === 'walk_in'
  const orgInitials = orgName
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase()

  return (
    <div
      data-pdf-root="true"
      style={{
        width: '794px',
        padding: '32px 40px',
        backgroundColor: '#ffffff',
        color: '#18181b',
        fontFamily: 'system-ui, -apple-system, "Noto Nastaliq Urdu", "Noto Sans Arabic", sans-serif',
        fontSize: '13px',
        lineHeight: 1.55,
        boxSizing: 'border-box',
      }}
    >
      {/* Header & Case Details */}
      <div data-pdf-section="header-details" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #18181b',
            paddingBottom: '14px',
            marginBottom: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={orgName}
                style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '8px' }}
              />
            ) : (
              <div
                aria-hidden="true"
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '8px',
                  backgroundColor: '#18181b',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '15px',
                  flexShrink: 0,
                }}
              >
                {orgInitials || 'S'}
              </div>
            )}
            <div>
              <div style={{ fontSize: '18px', fontWeight: 700 }}>{orgName}</div>
              <div style={{ fontSize: '12px', color: '#52525b' }}>
                Rescue Case Dossier • Exported {fmtDate(exportedAt)}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'monospace' }}>
              {report.report_number}
            </div>
            <div style={{ fontSize: '12px', textTransform: 'uppercase', color: '#3f3f46' }}>
              Status: {formatPdfField(report.status)}
            </div>
          </div>
        </div>

        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Case Details
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
          <div><strong>Category:</strong> {formatPdfField(report.category)}</div>
          <div><strong>Species:</strong> {formatPdfField(report.species)}</div>
          <div><strong>Life Stage:</strong> {formatPdfField(report.life_stage)}</div>
          <div><strong>Animal Count:</strong> {report.animal_count ?? 1}</div>
          <div><strong>Intake Source:</strong> {formatPdfField(report.intake_source)}</div>
          <div><strong>Transport:</strong> {formatPdfField(report.transport_type)}</div>
          <div><strong>Disposition:</strong> {formatPdfDisposition(report.disposition_type)}</div>
          <div><strong>Created:</strong> {fmtDate(report.created_at)}</div>
        </div>
        <div style={{ marginTop: '8px' }}>
          <strong>Chief Complaint:</strong>
          <div dir="auto" style={{ marginTop: '2px', whiteSpace: 'pre-wrap' }}>
            {report.chief_complaint || '—'}
          </div>
        </div>
        {groupSummary ? (
          <div style={{ marginTop: '6px' }}>
            <strong>Group Roster:</strong>{' '}
            <span dir="auto">{groupSummary}</span>
          </div>
        ) : null}
        {report.legal_notes ? (
          <div style={{ marginTop: '8px', padding: '8px', background: '#f4f4f5', borderRadius: '4px' }}>
            <strong>Legal Notes:</strong>
            <div dir="auto" style={{ marginTop: '2px', whiteSpace: 'pre-wrap' }}>
              {report.legal_notes}
            </div>
          </div>
        ) : null}
        {report.dismissal_reason ? (
          <div style={{ marginTop: '8px', padding: '8px', background: '#fef2f2', borderRadius: '4px' }}>
            <strong>Dismissal / Cancellation Reason:</strong>
            <div dir="auto" style={{ marginTop: '2px', whiteSpace: 'pre-wrap' }}>
              {report.dismissal_reason}
            </div>
          </div>
        ) : null}
      </div>

      {/* Location */}
      <div data-pdf-section="location" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Location
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
          <div>
            <strong>Area / City:</strong>{' '}
            <span dir="auto">
              {[report.location_area, report.city].filter(Boolean).join(', ') || '—'}
            </span>
          </div>
          <div>
            <strong>Landmark:</strong>{' '}
            <span dir="auto">{report.location_landmark || '—'}</span>
          </div>
          <div>
            <strong>Coordinates:</strong>{' '}
            {report.latitude != null && report.longitude != null
              ? `${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}`
              : '—'}
          </div>
        </div>
      </div>

      {/* Reporter Details (unredacted for admin) */}
      <div data-pdf-section="reporter" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Reporter Details
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px 12px' }}>
          <div>
            <strong>Name:</strong>{' '}
            <span dir="auto">{report.reporter_name || '—'}</span>
          </div>
          <div>
            <strong>Phone:</strong> {report.reporter_phone || '—'}
          </div>
          <div>
            <strong>CNIC:</strong> {report.reporter_cnic || '—'}
          </div>
        </div>
      </div>

      {/* Stage Timeline */}
      <div data-pdf-section="timeline" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Stage Timeline
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
          <div><strong>Logged:</strong> {fmtDate(report.stage_logged_at)}</div>
          <div><strong>Accepted:</strong> {isWalkIn ? 'N/A' : fmtDate(report.stage_accepted_at)}</div>
          <div><strong>Dispatched:</strong> {isWalkIn ? 'N/A' : fmtDate(report.stage_dispatched_at)}</div>
          <div><strong>Attended:</strong> {fmtDate(report.stage_attended_at)}</div>
        </div>
      </div>

      {/* Linked Animals */}
      {allLinkedAnimals.length > 0 ? (
        <div data-pdf-section="linked-animals" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
            Linked Animal{allLinkedAnimals.length > 1 ? 's' : ''} ({allLinkedAnimals.length})
          </h2>
          <div style={{ display: 'grid', gap: '8px' }}>
            {allLinkedAnimals.map((animal) => (
              <div
                key={animal.shelter_code}
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '6px 12px' }}
              >
                <div><strong>Code:</strong> {animal.shelter_code}</div>
                <div><strong>Name:</strong> <span dir="auto">{animal.name || '—'}</span></div>
                <div><strong>Species:</strong> {formatPdfField(animal.species)}</div>
                <div><strong>Status:</strong> {animal.status_label || '—'}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Attached Photos */}
      {photos.length > 0 ? (
        <div data-pdf-section="photos" style={{ backgroundColor: '#ffffff', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
            Attached Photos ({photos.length})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {photos.map((p) =>
              p.dataUrl ? (
                <img
                  key={p.id}
                  src={p.dataUrl}
                  alt={`Report photo ${p.id}`}
                  style={{
                    width: '100%',
                    height: '200px',
                    objectFit: 'cover',
                    borderRadius: '6px',
                    border: '1px solid #e4e4e7',
                  }}
                />
              ) : (
                <div
                  key={p.id}
                  style={{
                    height: '120px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px dashed #d4d4d8',
                    borderRadius: '6px',
                    color: '#71717a',
                    fontSize: '12px',
                  }}
                >
                  Photo unavailable offline ({p.id})
                </div>
              ),
            )}
          </div>
        </div>
      ) : null}

      {/* Footer Accreditation */}
      <div
        data-pdf-section="footer"
        style={{
          borderTop: '1px solid #e4e4e7',
          paddingTop: '10px',
          marginTop: '16px',
          fontSize: '11px',
          color: '#71717a',
          textAlign: 'center',
          backgroundColor: '#ffffff',
        }}
      >
        Sanctuary, a free software by The Mohsin Project Global
      </div>
    </div>
  )
}
