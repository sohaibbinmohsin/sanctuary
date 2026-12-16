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
  photos: CasePdfPhoto[]
  exportedAt: string
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

export function CasePdfTemplate({
  report,
  orgName,
  logoDataUrl,
  linkedAnimal,
  photos,
  exportedAt,
}: CasePdfTemplateProps) {
  return (
    <div
      style={{
        width: '794px',
        padding: '36px 40px',
        backgroundColor: '#ffffff',
        color: '#18181b',
        fontFamily: 'system-ui, -apple-system, "Noto Nastaliq Urdu", "Noto Sans Arabic", sans-serif',
        fontSize: '13px',
        lineHeight: 1.55,
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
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
              style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '6px' }}
            />
          ) : null}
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
            Status: {report.status}
          </div>
        </div>
      </div>

      {/* Case & Complaint */}
      <div style={{ marginBottom: '16px' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Case Details
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
          <div><strong>Category:</strong> {report.category || '—'}</div>
          <div><strong>Species:</strong> {report.species || '—'}</div>
          <div><strong>Life Stage:</strong> {report.life_stage || '—'}</div>
          <div><strong>Animal Count:</strong> {report.animal_count ?? 1}</div>
          <div><strong>Intake Source:</strong> {report.intake_source || '—'}</div>
          <div><strong>Transport:</strong> {report.transport_type || '—'}</div>
          <div><strong>Disposition:</strong> {report.disposition_type || '—'}</div>
          <div><strong>Created:</strong> {fmtDate(report.created_at)}</div>
        </div>
        <div style={{ marginTop: '8px' }}>
          <strong>Chief Complaint:</strong>
          <div dir="auto" style={{ marginTop: '2px', whiteSpace: 'pre-wrap' }}>
            {report.chief_complaint || '—'}
          </div>
        </div>
        {report.group_breakdown ? (
          <div style={{ marginTop: '6px' }}>
            <strong>Group Breakdown:</strong>{' '}
            <span dir="auto">{report.group_breakdown}</span>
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
      <div style={{ marginBottom: '16px' }}>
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
      <div style={{ marginBottom: '16px' }}>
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
      <div style={{ marginBottom: '16px' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
          Stage Timeline
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
          <div><strong>Logged:</strong> {fmtDate(report.stage_logged_at)}</div>
          <div><strong>Accepted:</strong> {fmtDate(report.stage_accepted_at)}</div>
          <div><strong>Dispatched:</strong> {fmtDate(report.stage_dispatched_at)}</div>
          <div><strong>Attended:</strong> {fmtDate(report.stage_attended_at)}</div>
        </div>
      </div>

      {/* Linked Animal */}
      {linkedAnimal ? (
        <div style={{ marginBottom: '16px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 8px', borderBottom: '1px solid #e4e4e7', paddingBottom: '4px' }}>
            Linked Animal
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
            <div><strong>Shelter Code:</strong> {linkedAnimal.shelter_code}</div>
            <div><strong>Name:</strong> <span dir="auto">{linkedAnimal.name || '—'}</span></div>
            <div><strong>Species:</strong> {linkedAnimal.species}</div>
            <div><strong>Status:</strong> {linkedAnimal.status_label || '—'}</div>
          </div>
        </div>
      ) : null}

      {/* Attached Photos */}
      {photos.length > 0 ? (
        <div>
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
    </div>
  )
}
