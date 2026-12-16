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

const DEFAULT_DATASETS: DataControlsDatasetSelection = {
  reports: true,
  animals: true,
  treatments: true,
  ledger: true,
  checklists: true,
}

export function DataControlsScreen() {
  const db = useDb()
  const { member, loading } = useCurrentMember()

  const [preset, setPreset] = useState<'full' | 'custom'>('full')
  const [datasets, setDatasets] = useState<DataControlsDatasetSelection>(DEFAULT_DATASETS)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [reportStatus, setReportStatus] = useState('')
  const [animalStatusId, setAnimalStatusId] = useState('')
  const [includeArchived, setIncludeArchived] = useState(true)
  const [includeMedia, setIncludeMedia] = useState(true)
  const [format, setFormat] = useState<'zip' | 'xlsx'>('zip')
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

  function applyPreset(next: 'full' | 'custom') {
    setPreset(next)
    if (next === 'full') {
      setDatasets(DEFAULT_DATASETS)
      setDateFrom('')
      setDateTo('')
      setReportStatus('')
      setAnimalStatusId('')
      setIncludeArchived(true)
      setIncludeMedia(true)
      setFormat('zip')
    }
  }

  function toggleDataset(key: keyof DataControlsDatasetSelection) {
    setPreset('custom')
    setDatasets((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      if (!next.reports && format === 'xlsx') {
        setFormat('zip')
      }
      return next
    })
  }

  const anyDatasetSelected = Object.values(datasets).some(Boolean)

  async function handleExport() {
    if (!db || !member || !isAdmin || !anyDatasetSelected) return
    setBusy(true)
    setError(null)
    setResult(null)
    setProgress({ phase: 'Starting export…', done: 0, total: 1 })
    try {
      const res = await runDataControlsExport(
        db,
        {
          orgId: member.orgId,
          orgName: member.orgName,
          exportedBy: member.userId ?? 'admin',
          role: member.role,
        },
        {
          datasets,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          reportStatus: reportStatus || undefined,
          animalStatusId: animalStatusId || undefined,
          includeArchived,
          includeMedia,
          format,
        },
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

  if (!loading && member && !isAdmin) {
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
          <Link to="/settings" className="button button--secondary">
            <ArrowLeft weight="bold" size={16} aria-hidden />
            Back to Settings
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="screen settings-screen">
      <div style={{ marginBottom: '0.75rem' }}>
        <Link to="/settings" className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', textDecoration: 'none' }}>
          <ArrowLeft weight="bold" size={15} aria-hidden />
          Back to Settings
        </Link>
      </div>

      <PageHeader
        title="Data controls"
        subtitle="Export full archives or filtered datasets for your organization."
      />

      <div className="panel stack" style={{ marginBottom: '1.25rem' }}>
        <p className="section-label">Export preset</p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant={preset === 'full' ? 'primary' : 'secondary'}
            onClick={() => applyPreset('full')}
          >
            Full Shelter Archive (ZIP)
          </Button>
          <Button
            type="button"
            variant={preset === 'custom' ? 'primary' : 'secondary'}
            onClick={() => applyPreset('custom')}
          >
            Custom / Filtered Export
          </Button>
        </div>
      </div>

      <div className="panel stack" style={{ marginBottom: '1.25rem' }}>
        <p className="section-label">Datasets</p>
        <div className="stack" style={{ gap: '0.5rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={datasets.reports}
              onChange={() => toggleDataset('reports')}
            />
            <span>Rescue Reports (includes linked animals &amp; treatments in Excel)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={datasets.animals}
              onChange={() => toggleDataset('animals')}
            />
            <span>Animals (includes relationships)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={datasets.treatments}
              onChange={() => toggleDataset('treatments')}
            />
            <span>Treatments</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={datasets.ledger}
              onChange={() => toggleDataset('ledger')}
            />
            <span>Ledger</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={datasets.checklists}
              onChange={() => toggleDataset('checklists')}
            />
            <span>Checklists</span>
          </label>
        </div>
      </div>

      <div className="panel stack" style={{ marginBottom: '1.25rem' }}>
        <p className="section-label">Filters &amp; options</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <label className="stack" style={{ gap: '0.25rem' }}>
            <span className="muted">From date</span>
            <input
              type="date"
              className="input"
              value={dateFrom}
              onChange={(e) => {
                setPreset('custom')
                setDateFrom(e.target.value)
              }}
            />
          </label>
          <label className="stack" style={{ gap: '0.25rem' }}>
            <span className="muted">To date</span>
            <input
              type="date"
              className="input"
              value={dateTo}
              onChange={(e) => {
                setPreset('custom')
                setDateTo(e.target.value)
              }}
            />
          </label>
          {datasets.reports ? (
            <label className="stack" style={{ gap: '0.25rem' }}>
              <span className="muted">Report status</span>
              <select
                className="input"
                aria-label="Report status"
                value={reportStatus}
                onChange={(e) => {
                  setPreset('custom')
                  setReportStatus(e.target.value)
                }}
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
          {datasets.animals ? (
            <label className="stack" style={{ gap: '0.25rem' }}>
              <span className="muted">Animal status</span>
              <select
                className="input"
                aria-label="Animal status"
                value={animalStatusId}
                onChange={(e) => {
                  setPreset('custom')
                  setAnimalStatusId(e.target.value)
                }}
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

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              setPreset('custom')
              setIncludeArchived(e.target.checked)
            }}
          />
          <span>Include archived records</span>
        </label>

        {format === 'zip' ? (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={includeMedia}
              onChange={(e) => {
                setPreset('custom')
                setIncludeMedia(e.target.checked)
              }}
            />
            <span>Include photos &amp; attachments (may take longer)</span>
          </label>
        ) : null}
      </div>

      <div className="panel stack">
        <p className="section-label">Format &amp; download</p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <input
              type="radio"
              name="export-format"
              checked={format === 'zip'}
              onChange={() => setFormat('zip')}
            />
            <span>Complete Archive (.zip — CSVs, JSON, Excel, Media)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <input
              type="radio"
              name="export-format"
              checked={format === 'xlsx'}
              disabled={!datasets.reports}
              onChange={() => setFormat('xlsx')}
            />
            <span>Reports Excel (.xlsx)</span>
          </label>
        </div>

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

        {busy && progress ? (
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
        ) : null}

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
      </div>
    </section>
  )
}
