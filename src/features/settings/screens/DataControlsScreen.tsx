import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, DownloadSimple } from '@phosphor-icons/react'
import { useDb } from '@/shared/hooks/useDb'
import { useCurrentMember } from '@/shared/hooks/useCurrentMember'
import { listStatuses, type AnimalStatus } from '@/features/statuses/domain/statuses'
import {
  runDataControlsExport,
  type DataControlsDatasetSelection,
  type DataControlsExportProgress,
  type DataControlsExportResult,
} from '@/features/settings/domain/dataControls'
import { PageHeader } from '@/shared/ui/PageHeader'
import { Button } from '@/shared/ui/Button'

const FULL_DATASETS: DataControlsDatasetSelection = {
  reports: true,
  animals: true,
  treatments: true,
  ledger: true,
  checklists: true,
  donors: true,
}

const REPORTS_ONLY_DATASETS: DataControlsDatasetSelection = {
  reports: true,
  animals: false,
  treatments: false,
  ledger: false,
  checklists: false,
  donors: false,
}

export function DataControlsScreen() {
  const db = useDb()
  const { member, loading } = useCurrentMember()

  const [mode, setMode] = useState<'full' | 'custom'>('full')
  const [format, setFormat] = useState<'zip' | 'xlsx'>('zip')
  const [datasets, setDatasets] = useState<DataControlsDatasetSelection>(FULL_DATASETS)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [reportStatus, setReportStatus] = useState('')
  const [animalStatusId, setAnimalStatusId] = useState('')
  const [includeArchived, setIncludeArchived] = useState(true)
  const [includeMedia, setIncludeMedia] = useState(true)
  const [animalStatuses, setAnimalStatuses] = useState<AnimalStatus[]>([])

  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<DataControlsExportProgress | null>(null)
  const [result, setResult] = useState<DataControlsExportResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!db || !member?.orgId) return
    void listStatuses(db, member.orgId)
      .then((list) => setAnimalStatuses(list.filter((s) => !s.archived)))
      .catch(() => setAnimalStatuses([]))
  }, [db, member?.orgId])

  const isAdmin = member?.role === 'admin'

  function toggleDataset(key: keyof DataControlsDatasetSelection) {
    setDatasets((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const effectiveDatasets =
    mode === 'full'
      ? FULL_DATASETS
      : format === 'xlsx'
        ? REPORTS_ONLY_DATASETS
        : datasets

  const anyDatasetSelected = Object.values(effectiveDatasets).some(Boolean)

  async function handleExport() {
    if (!db || !member || !isAdmin || !anyDatasetSelected) return
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress({ phase: 'Starting export…', done: 0, total: 1 })
    try {
      const options =
        mode === 'full'
          ? {
              datasets: FULL_DATASETS,
              includeArchived: true,
              includeMedia: true,
              format: 'zip' as const,
            }
          : {
              datasets: effectiveDatasets,
              dateFrom: dateFrom || undefined,
              dateTo: dateTo || undefined,
              reportStatus: effectiveDatasets.reports ? reportStatus || undefined : undefined,
              animalStatusId: effectiveDatasets.animals ? animalStatusId || undefined : undefined,
              includeArchived,
              includeMedia: format === 'zip' ? includeMedia : false,
              format,
            }

      const res = await runDataControlsExport(
        db,
        {
          orgId: member.orgId,
          orgName: member.orgName,
          exportedBy: member.userId ?? 'admin',
          role: member.role,
        },
        options,
        (p) => setProgress(p),
      )

      const url = URL.createObjectURL(res.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.filename
      a.click()
      URL.revokeObjectURL(url)
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="screen settings-screen">
        <PageHeader
          title="Data controls"
          subtitle="Loading organization permissions…"
        />
      </section>
    )
  }

  if (!isAdmin) {
    return (
      <section className="screen settings-screen">
        <PageHeader
          title="Data controls"
          subtitle="Export shelter records and reports."
        />
        <div className="panel stack">
          <p className="muted" style={{ margin: 0 }}>
            Only organization admins can access Data Controls and export shelter records.
          </p>
          <Button to="/settings" variant="secondary">
            <ArrowLeft weight="bold" size={16} aria-hidden />
            Back to Settings
          </Button>
        </div>
      </section>
    )
  }

  const progressBlock =
    busy && progress ? (
      <div className="stack" style={{ gap: '0.35rem' }}>
        <progress
          value={progress.done}
          max={Math.max(progress.total, 1)}
          style={{ width: '100%' }}
        />
        <p className="muted" style={{ margin: 0 }}>
          {progress.phase}
        </p>
      </div>
    ) : null

  const feedbackBlock = (
    <>
      {error ? (
        <p className="form-error" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}
      {result ? (
        <div className="stack" style={{ gap: '0.25rem' }}>
          <p style={{ margin: 0, fontWeight: 500 }}>
            Export complete: {result.filename}
          </p>
          {result.skippedMedia.length > 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              {result.skippedMedia.length} photo(s) were unavailable offline and skipped.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  )

  return (
    <section className="screen settings-screen">
      <div style={{ marginBottom: '0.75rem' }}>
        <Link
          to="/settings"
          className="muted"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', textDecoration: 'none' }}
        >
          <ArrowLeft weight="bold" size={15} aria-hidden />
          Back to Settings
        </Link>
      </div>

      <PageHeader
        title="Data controls"
        subtitle="Download a complete shelter backup or customize a filtered export."
      />

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <Button
          type="button"
          variant={mode === 'full' ? 'primary' : 'secondary'}
          onClick={() => {
            setMode('full')
            setResult(null)
            setError(null)
          }}
        >
          Full Backup
        </Button>
        <Button
          type="button"
          variant={mode === 'custom' ? 'primary' : 'secondary'}
          onClick={() => {
            setMode('custom')
            setResult(null)
            setError(null)
          }}
        >
          Custom Export
        </Button>
      </div>

      {mode === 'full' ? (
        <div className="panel stack">
          <p className="section-label">Full shelter backup (.zip)</p>
          <p className="muted" style={{ margin: 0 }}>
            Includes all rescue reports (with multi-sheet Excel), animals, treatments,
            ledger entries, checklists, donors, and all photos/attachments. Large archives with
            many photos may take a moment.
          </p>
          <Button
            type="button"
            variant="primary"
            disabled={busy || !member}
            onClick={() => void handleExport()}
          >
            <DownloadSimple weight="bold" size={16} aria-hidden />
            {busy ? progress?.phase ?? 'Preparing backup…' : 'Download full backup (.zip)'}
          </Button>
          {progressBlock}
          {feedbackBlock}
        </div>
      ) : (
        <div className="stack" style={{ gap: '1.25rem' }}>
          <div className="panel stack">
            <p className="section-label">1. Choose format</p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <label className="check-row">
                <input
                  type="radio"
                  name="export-format"
                  style={{ width: 'auto', height: 'auto', minHeight: 0, padding: 0 }}
                  checked={format === 'zip'}
                  onChange={() => setFormat('zip')}
                />
                <span>Custom Archive (.zip — CSVs, JSON, Excel, Media)</span>
              </label>
              <label className="check-row">
                <input
                  type="radio"
                  name="export-format"
                  style={{ width: 'auto', height: 'auto', minHeight: 0, padding: 0 }}
                  checked={format === 'xlsx'}
                  onChange={() => setFormat('xlsx')}
                />
                <span>Reports Excel (.xlsx)</span>
              </label>
            </div>
          </div>

          {format === 'zip' ? (
            <div className="panel stack">
              <p className="section-label">2. Select datasets</p>
              <div className="stack" style={{ gap: '0.5rem' }}>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.reports}
                    onChange={() => toggleDataset('reports')}
                  />
                  <span>Rescue Reports (includes linked animals &amp; treatments in Excel)</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.animals}
                    onChange={() => toggleDataset('animals')}
                  />
                  <span>Animals (includes relationships)</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.treatments}
                    onChange={() => toggleDataset('treatments')}
                  />
                  <span>Treatments</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.ledger}
                    onChange={() => toggleDataset('ledger')}
                  />
                  <span>Ledger</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.checklists}
                    onChange={() => toggleDataset('checklists')}
                  />
                  <span>Checklists</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={datasets.donors}
                    onChange={() => toggleDataset('donors')}
                  />
                  <span>Donors</span>
                </label>
              </div>
            </div>
          ) : null}

          <div className="panel stack">
            <p className="section-label">
              {format === 'zip' ? '3. Filters & options' : '2. Filter reports'}
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.75rem',
              }}
            >
              <label className="stack" style={{ gap: '0.25rem' }}>
                <span className="muted">From date</span>
                <input
                  type="date"
                  className="input"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>
              <label className="stack" style={{ gap: '0.25rem' }}>
                <span className="muted">To date</span>
                <input
                  type="date"
                  className="input"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>
              {effectiveDatasets.reports ? (
                <label className="stack" style={{ gap: '0.25rem' }}>
                  <span className="muted">Report status</span>
                  <select
                    className="input"
                    aria-label="Report status"
                    value={reportStatus}
                    onChange={(e) => setReportStatus(e.target.value)}
                  >
                    <option value="">All report statuses</option>
                    <option value="logged">Logged</option>
                    <option value="accepted">Accepted</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="attended">Attended</option>
                    <option value="cancelled">Cancelled / Dismissed</option>
                  </select>
                </label>
              ) : null}
              {effectiveDatasets.animals ? (
                <label className="stack" style={{ gap: '0.25rem' }}>
                  <span className="muted">Animal status</span>
                  <select
                    className="input"
                    aria-label="Animal status"
                    value={animalStatusId}
                    onChange={(e) => setAnimalStatusId(e.target.value)}
                  >
                    <option value="">All animal statuses</option>
                    {animalStatuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>Include archived records</span>
            </label>

            {format === 'zip' ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={includeMedia}
                  onChange={(e) => setIncludeMedia(e.target.checked)}
                />
                <span>Include photos &amp; attachments (may take longer)</span>
              </label>
            ) : null}

            <Button
              type="button"
              variant="primary"
              disabled={busy || !member || !anyDatasetSelected}
              onClick={() => void handleExport()}
            >
              <DownloadSimple weight="bold" size={16} aria-hidden />
              {busy
                ? progress?.phase ?? 'Preparing export…'
                : format === 'xlsx'
                  ? 'Export Reports Excel'
                  : 'Export archive'}
            </Button>
            {progressBlock}
            {feedbackBlock}
          </div>
        </div>
      )}
    </section>
  )
}
