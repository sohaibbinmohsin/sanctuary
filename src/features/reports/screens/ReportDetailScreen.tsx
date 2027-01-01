import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CaretDown,
  CheckCircle,
  Truck,
  FirstAid,
  XCircle,
  HouseSimple,
  User,
  ArrowCounterClockwise,
  PencilSimple,
  MagnifyingGlass,
  Scales,
  Skull,
  ShareNetwork,
  FilePdf,
  LinkBreak,
} from '@phosphor-icons/react'
import { useDb } from '@/shared/hooks/useDb'
import { supabase } from '@/shared/lib/supabase'
import { useCurrentMember } from '@/shared/hooks/useCurrentMember'
import {
  getRescueReportById,
  getPhotosForReport,
  updateReportStage,
  completeReportWithDisposition,
  updateReportLegalNotes,
  syncReportPhotosToAnimal,
  createAnimalFromRescueReport,
  type RescueReport,
} from '@/features/reports/domain/rescueReports'
import { ensurePartnerLogoCached } from '@/features/settings/domain/partnerLogo'
import { exportCasePdf } from '@/features/reports/domain/casePdf'
import { updateReportInCache } from '@/features/reports/domain/reportsCache'
import {
  getReportCompletionStatus,
  type ReportCompletionResult,
} from '@/features/reports/domain/reportOutcomes'
import { ReportPipelineTracker } from '@/features/reports/components/ReportPipelineTracker'
import { ReportFactsGrid } from '@/features/reports/components/ReportFactsGrid'
import { LegalActionModal } from '@/features/reports/components/LegalActionModal'
import { DismissReportModal } from '@/features/reports/components/DismissReportModal'
import { MoraleToast } from '@/shared/ui/MoraleToast'
import {
  getOpenPublicReportById,
  acceptPublicReport,
  declinePublicReport,
} from '@/features/reports/domain/publicBroadcast'
import '@/features/reports/reports.css'

export function ReportDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const db = useDb()
  const { member } = useCurrentMember()

  const [report, setReport] = useState<RescueReport | null>(null)
  const [outcomeStatus, setOutcomeStatus] = useState<ReportCompletionResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false)
  const [isLegalEditingOnly, setIsLegalEditingOnly] = useState(false)
  const [isDismissModalOpen, setIsDismissModalOpen] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfNotice, setPdfNotice] = useState<string | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false)
  const [shareLoading, setShareLoading] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const dropdownRef = useRef<HTMLDivElement>(null)

  const loadReport = useCallback(async (isInitial = false) => {
    if (!db || !id) return
    if (isInitial) setLoading(true)
    setError(null)
    try {
      let data = await getRescueReportById(db, id)
      if (!data && member?.orgId) {
        data = await getOpenPublicReportById(member.orgId, id).catch(() => null)
      }
      if (!data && typeof supabase?.from === 'function') {
        const { data: remoteRow } = await supabase
          .from('rescue_reports')
          .select('*')
          .eq('id', id)
          .maybeSingle()
        if (remoteRow) {
          data = remoteRow as RescueReport
        }
      }
      setReport(data)
      if (data) {
        updateReportInCache(data)
        try {
          const outcome = await getReportCompletionStatus(db, data)
          setOutcomeStatus(outcome)
        } catch (err) {
          console.error('Failed to load report outcome status', err)
        }
      }
    } catch (err) {
      console.error('Failed to load rescue report', err)
      setError(err instanceof Error ? err.message : 'Failed to load report')
    } finally {
      if (isInitial) setLoading(false)
    }
  }, [db, id, member?.orgId])

  function handleShareTrackingLink() {
    if (!report) return
    setIsDropdownOpen(false)
    const fullUrl = `${window.location.origin}/report/track/${report.report_number}`
    if ((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) {
      navigator.clipboard?.writeText(fullUrl).catch(() => {})
      setToast('Tracking link copied to clipboard')
    } else {
      setIsShareModalOpen(true)
    }
  }

  async function handleExportPdf() {
    if (!db || !report || !member || member.role !== 'admin') return
    setIsDropdownOpen(false)
    setPdfBusy(true)
    setPdfError(null)
    setPdfNotice(null)
    try {
      const photos = await getPhotosForReport(db, report.id)
      const linkedIds = new Set<string>()
      if (report.animal_id) linkedIds.add(report.animal_id)
      if (report.group_breakdown) {
        try {
          const parsed = JSON.parse(report.group_breakdown)
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item && typeof item.animalId === 'string' && item.animalId) {
                linkedIds.add(item.animalId)
              }
              if (item && Array.isArray(item.animalIds)) {
                for (const aid of item.animalIds) {
                  if (typeof aid === 'string' && aid) linkedIds.add(aid)
                }
              }
            }
          }
        } catch {
          // ignore non-JSON group_breakdown
        }
      }

      const linkedAnimals: Array<{
        shelter_code: string
        name: string | null
        species: string
        status_label: string | null
      }> = []
      for (const aid of linkedIds) {
        const row = await db.getOptional<{
          shelter_code: string
          name: string | null
          species: string
          status_label: string | null
        }>(
          `SELECT a.shelter_code, a.name, a.species, s.label as status_label
           FROM animals a
           LEFT JOIN animal_statuses s ON s.id = a.status_id
           WHERE a.id = ?`,
          [aid],
        )
        if (row) linkedAnimals.push(row)
      }

      let logoDataUrl: string | null = null
      try {
        let logoR2Key = member.orgLogoR2Key
        if (!logoR2Key) {
          const orgRow = await db.getOptional<{ logo_r2_key: string | null }>(
            `SELECT logo_r2_key FROM organizations WHERE id = ?`,
            [member.orgId],
          )
          logoR2Key = orgRow?.logo_r2_key ?? null
        }
        const logoBlob = await ensurePartnerLogoCached(member.orgId, logoR2Key)
        if (logoBlob) {
          logoDataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader()
            r.onload = () => resolve(String(r.result))
            r.onerror = () => reject(r.error)
            r.readAsDataURL(logoBlob)
          })
        }
      } catch {
        logoDataUrl = null
      }
      const { blob, filename, skippedPhotos } = await exportCasePdf({
        report,
        orgName: member.orgName,
        orgInitials: member.orgInitials,
        logoDataUrl,
        linkedAnimals,
        photos,
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      if (skippedPhotos > 0) {
        setPdfNotice(
          `PDF exported (${skippedPhotos} photo(s) were unavailable offline and skipped).`,
        )
      }
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF export failed. Try again.')
    } finally {
      setPdfBusy(false)
    }
  }

  async function handleStopSharingLink() {
    if (!report) return
    setIsDropdownOpen(false)
    setShareLoading(true)
    try {
      if (typeof supabase?.rpc === 'function') {
        const { error: rpcError } = await supabase.rpc(
          'disable_report_public_tracking',
          { p_report_id: report.id },
        )
        if (rpcError) throw new Error(rpcError.message)
      }
      if (db) {
        await db
          .execute(
            `UPDATE rescue_reports SET is_public_trackable = 0 WHERE id = ?`,
            [report.id],
          )
          .catch(() => {})
      }
      setReport((prev) =>
        prev ? ({ ...prev, is_public_trackable: 0 } as any) : prev,
      )
      setToast('Public tracking link disabled')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not disable public tracking.',
      )
    } finally {
      setShareLoading(false)
    }
  }

  useEffect(() => {
    loadReport(true)
  }, [loadReport])

  // Ensure report photos are synced to linked animal record
  useEffect(() => {
    if (!db || !report?.id || !report?.animal_id || !member?.orgId) return
    void syncReportPhotosToAnimal(db, report.id, report.animal_id, member.orgId)
  }, [db, report?.id, report?.animal_id, member?.orgId])

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isDropdownOpen])

  async function handleMarkDOA() {
    if (!db || !report) return
    setActionLoading(true)
    setIsDropdownOpen(false)
    try {
      await completeReportWithDisposition(db, report.id, 'deceased_doa')
      await loadReport()
    } catch (err) {
      console.error('Failed to mark report DOA', err)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleStageTransition(
    stage: 'logged' | 'accepted' | 'dispatched' | 'attended' | 'cancelled',
    transportType?: 'ambulance' | 'reporter',
  ) {
    if (!db || !report) return
    setActionLoading(true)
    setIsDropdownOpen(false)
    try {
      const isUnclaimedPublic =
        Boolean((report as RescueReport & { is_public_broadcast?: number | boolean }).is_public_broadcast) &&
        !report.org_id
      if (isUnclaimedPublic && stage === 'accepted' && member?.orgId) {
        const res = await acceptPublicReport(report.id, member.orgId)
        if (!res.claimed) {
          setToast('This report was already accepted by another organization.')
          navigate('/reports')
          return
        }
        await loadReport()
        setToast('Report accepted')
        return
      }
      if (stage === 'attended') {
        let animalId = report.animal_id
        if (!animalId) {
          try {
            animalId = await createAnimalFromRescueReport(db, report, {
              orgId: report.org_id || member?.orgId,
              orgInitials: member?.orgInitials,
              disposition: 'admitted_shelter',
            })
          } catch (animalErr) {
            console.error('Failed to automatically create animal record', animalErr)
          }
        }
        await completeReportWithDisposition(
          db,
          report.id,
          'admitted_shelter',
          animalId || undefined,
        )
      } else {
        if (transportType !== undefined) {
          await updateReportStage(db, report.id, stage, transportType)
        } else {
          await updateReportStage(db, report.id, stage)
        }
      }
      await loadReport()
    } catch (err) {
      console.error(`Failed to update stage to ${stage}`, err)
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="reports-screen" aria-busy="true">
        <div className="reports-detail-wrap">
          <div className="case-detail-topbar">
            <Link to="/reports" className="back-link">
              <ArrowLeft size={18} weight="bold" aria-hidden />
              <span>Reports</span>
            </Link>
            <div className="skeleton" style={{ width: '9rem', height: '2.75rem' }} />
          </div>
          <div className="case-detail-header-unboxed">
            <div className="skeleton" style={{ width: '10rem', height: '2.25rem' }} />
            <div className="skeleton" style={{ width: '8rem', height: '1.75rem', borderRadius: '999px' }} />
          </div>
          <div className="skeleton" style={{ width: '100%', height: '5rem', marginBottom: '1.25rem' }} />
          <div className="report-facts-grid">
            <div className="skeleton" style={{ height: '11rem' }} />
            <div className="skeleton" style={{ height: '11rem' }} />
            <div className="skeleton" style={{ height: '9rem' }} />
            <div className="skeleton" style={{ height: '9rem' }} />
          </div>
        </div>
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="reports-screen">
        <div className="reports-detail-wrap">
          <Link to="/reports" className="back-link">
            <ArrowLeft size={18} weight="bold" aria-hidden />
            <span>Reports</span>
          </Link>
          <div className="reports-empty-state" style={{ marginTop: '20px' }}>
            <h3>Report Not Found</h3>
            <p>Could not locate emergency report {id}.</p>
          </div>
        </div>
      </div>
    )
  }

  const status = report.status ?? 'logged'
  const disp = report.disposition_type
  const isCruelty = report.category === 'cruelty'
  const isGroup = Boolean(
    (report.animal_count && report.animal_count > 1) ||
    (outcomeStatus && (outcomeStatus.activeCount + outcomeStatus.completedCount) > 1) ||
    report.group_breakdown,
  )

  // Status badge styling and text
  let statusBadgeLabel = isCruelty
    ? 'New Complaint (Awaiting Investigation)'
    : 'New Report (Awaiting Decision)'
  let statusBadgeClass = 'status-badge-clean new'

  if (status === 'accepted') {
    statusBadgeLabel = isCruelty ? 'Under Investigation' : 'Accepted'
    statusBadgeClass = 'status-badge-clean accepted'
  } else if (status === 'dispatched') {
    if (isCruelty) {
      statusBadgeLabel = 'Notice / Legal Action'
      statusBadgeClass = 'status-badge-clean active'
    } else {
      statusBadgeLabel =
        report.transport_type === 'reporter'
          ? 'Dispatched (Reporter Transport)'
          : 'Dispatched (Ambulance)'
      statusBadgeClass = 'status-badge-clean active'
    }
  } else if (status === 'attended') {
    if (disp === 'deceased_doa') {
      statusBadgeLabel = 'Dead on Arrival (DOA)'
      statusBadgeClass = 'status-badge-clean declined'
    } else if (outcomeStatus?.isCompleted) {
      if (disp === 'spot_released') {
        statusBadgeLabel = isCruelty ? 'Resolved On-Site' : 'Spot Released (TNR)'
      } else {
        statusBadgeLabel = outcomeStatus.outcomeLabel || 'Completed'
      }
      statusBadgeClass = 'status-badge-clean completed'
    } else if (disp === 'spot_released') {
      statusBadgeLabel = isCruelty ? 'Resolved On-Site' : 'Spot Released (TNR)'
      statusBadgeClass = 'status-badge-clean completed'
    } else if (disp === 'admitted_shelter') {
      statusBadgeLabel = isCruelty ? 'In Custody' : 'In Care'
      statusBadgeClass = 'status-badge-clean shelter'
    } else {
      statusBadgeLabel = isCruelty ? 'In Custody' : 'In Care'
      statusBadgeClass = 'status-badge-clean shelter'
    }
  } else if (status === 'cancelled') {
    statusBadgeLabel = isCruelty ? 'Dismissed / Closed' : 'Declined / Cancelled'
    statusBadgeClass = 'status-badge-clean declined'
  }

  const isPublicReport =
    Boolean((report as RescueReport & { is_public_broadcast?: number | boolean }).is_public_broadcast) ||
    report.intake_source === 'public_form'

  return (
    <div className="reports-screen">
      <div className="reports-detail-wrap">
        {/* Topbar: Back Link + Stage Action Split Button */}
        <div className="case-detail-topbar">
          <Link to="/reports" className="back-link">
            <ArrowLeft size={18} weight="bold" aria-hidden />
            <span>Reports</span>
          </Link>

          <div className="case-top-actions" ref={dropdownRef}>
            {status === 'logged' && (
              <div className="split-btn-group">
                <button
                  type="button"
                  className="btn-brand-amber btn-main pressable"
                  onClick={() => handleStageTransition('accepted')}
                  disabled={actionLoading}
                >
                  {isCruelty ? (
                    <MagnifyingGlass size={16} weight="bold" aria-hidden />
                  ) : (
                    <CheckCircle size={16} weight="bold" aria-hidden />
                  )}
                  <span className="btn-text-full">
                    {isCruelty ? 'Begin Investigation' : 'Accept & Triage'}
                  </span>
                  <span className="btn-text-mobile">
                    {isCruelty ? 'Investigate' : 'Accept'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-toggle pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="More stage actions"
                  aria-label="More stage actions"
                  aria-expanded={isDropdownOpen}
                >
                  <CaretDown size={14} weight="bold" aria-hidden />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item danger"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        setIsDismissModalOpen(true)
                      }}
                    >
                      <XCircle size={15} weight="bold" aria-hidden />
                      <span>{isCruelty ? 'Dismiss / Close Complaint' : 'Decline / Cancel Report'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {status === 'accepted' && (
              <div className="split-btn-group">
                <button
                  type="button"
                  className="btn-brand-amber btn-main pressable"
                  onClick={() => {
                    if (isCruelty) {
                      setIsLegalEditingOnly(false)
                      setIsLegalModalOpen(true)
                    } else {
                      handleStageTransition('dispatched', 'ambulance')
                    }
                  }}
                  disabled={actionLoading}
                >
                  {isCruelty ? (
                    <Scales size={16} weight="bold" aria-hidden />
                  ) : (
                    <Truck size={16} weight="bold" aria-hidden />
                  )}
                  <span className="btn-text-full">
                    {isCruelty ? 'Log Notice / Legal Action' : 'Dispatch Ambulance'}
                  </span>
                  <span className="btn-text-mobile">
                    {isCruelty ? 'Legal Action' : 'Dispatch'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-toggle pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="More stage actions"
                  aria-label="More stage actions"
                  aria-expanded={isDropdownOpen}
                >
                  <CaretDown size={14} weight="bold" aria-hidden />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    {!isCruelty && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => handleStageTransition('dispatched', 'reporter')}
                      >
                        <User size={15} weight="bold" aria-hidden />
                        <span>Reporter Arranging Transport</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleStageTransition('logged')}
                    >
                      <ArrowCounterClockwise size={15} weight="bold" aria-hidden />
                      <span>Change decision</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item danger"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        setIsDismissModalOpen(true)
                      }}
                    >
                      <XCircle size={15} weight="bold" aria-hidden />
                      <span>{isCruelty ? 'Dismiss / Close Complaint' : 'Decline / Cancel Report'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {status === 'dispatched' && (
              <div className="split-btn-group">
                <button
                  type="button"
                  className="btn-brand-amber btn-main pressable"
                  onClick={() => handleStageTransition('attended')}
                  disabled={actionLoading}
                >
                  {isCruelty ? (
                    <HouseSimple size={16} weight="bold" aria-hidden />
                  ) : (
                    <FirstAid size={16} weight="bold" aria-hidden />
                  )}
                  <span className="btn-text-full">
                    {isCruelty ? 'Take into Custody' : 'Mark Attended'}
                  </span>
                  <span className="btn-text-mobile">
                    {isCruelty ? 'In Custody' : 'Attended'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-toggle pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="More stage actions"
                  aria-label="More stage actions"
                  aria-expanded={isDropdownOpen}
                >
                  <CaretDown size={14} weight="bold" aria-hidden />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    {isCruelty && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={async () => {
                          if (!db || !report) return
                          setActionLoading(true)
                          setIsDropdownOpen(false)
                          try {
                            await completeReportWithDisposition(db, report.id, 'spot_released')
                            await loadReport()
                          } catch (err) {
                            console.error('Failed to resolve cruelty case on site', err)
                          } finally {
                            setActionLoading(false)
                          }
                        }}
                      >
                        <CheckCircle size={15} weight="bold" aria-hidden />
                        <span>Resolve On-Site</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item danger"
                      onClick={handleMarkDOA}
                    >
                      <Skull size={15} weight="bold" aria-hidden />
                      <span>Dead on Arrival</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleStageTransition('accepted')}
                    >
                      <ArrowCounterClockwise size={15} weight="bold" aria-hidden />
                      <span>Change decision</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item danger"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        setIsDismissModalOpen(true)
                      }}
                    >
                      <XCircle size={15} weight="bold" aria-hidden />
                      <span>{isCruelty ? 'Dismiss / Close Complaint' : 'Cancel Dispatch / Untraceable'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {status === 'attended' && disp === 'deceased_doa' ? (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  aria-expanded={isDropdownOpen}
                  title="More stage actions"
                  aria-label="Dead on Arrival stage actions"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'var(--color-surface)',
                    color: 'var(--color-ink-muted)',
                    border: '1px solid var(--color-border)',
                    height: '44px',
                    padding: '0 16px',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  <Skull size={16} weight="bold" aria-hidden />
                  <span className="btn-text-full">Dead on Arrival</span>
                  <span className="btn-text-mobile">DOA</span>
                  <CaretDown size={14} weight="bold" aria-hidden style={{ marginLeft: '4px', opacity: 0.7 }} />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleStageTransition('dispatched')}
                    >
                      <ArrowCounterClockwise size={15} weight="bold" aria-hidden />
                      <span>Change decision</span>
                    </button>
                  </div>
                )}
              </div>
            ) : status === 'attended' ? (
              <div className="split-btn-group">
                {report.animal_id ? (
                  isGroup ? (
                    <Link
                      to={`/reports/${report.id}/animals`}
                      className="btn-brand-amber btn-main pressable"
                      style={{
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <HouseSimple size={16} weight="bold" aria-hidden />
                      <span className="btn-text-full">Open Profiles &rarr;</span>
                      <span className="btn-text-mobile">Profiles &rarr;</span>
                    </Link>
                  ) : (
                    <Link
                      to={`/animals/${report.animal_id}`}
                      state={{ backTo: `/reports/${report.id}`, backLabel: report.report_number || 'Report' }}
                      className="btn-brand-amber btn-main pressable"
                      style={{
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <HouseSimple size={16} weight="bold" aria-hidden />
                      <span className="btn-text-full">Open Profile &rarr;</span>
                      <span className="btn-text-mobile">Profile &rarr;</span>
                    </Link>
                  )
                ) : (
                  <div
                    className="btn-brand-amber btn-main"
                    style={{
                      cursor: 'default',
                      opacity: 0.9,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <CheckCircle size={16} weight="bold" aria-hidden />
                    <span>Case Attended</span>
                  </div>
                )}
                <button
                  type="button"
                  className="btn-toggle pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="More stage actions"
                  aria-label="More stage actions"
                  aria-expanded={isDropdownOpen}
                >
                  <CaretDown size={14} weight="bold" aria-hidden />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    {!report.animal_id && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={async () => {
                          setIsDropdownOpen(false)
                          setActionLoading(true)
                          try {
                            const animalId = await createAnimalFromRescueReport(db, report, {
                              orgId: report.org_id || member?.orgId,
                              orgInitials: member?.orgInitials,
                              disposition: 'admitted_shelter',
                            })
                            await completeReportWithDisposition(
                              db,
                              report.id,
                              'admitted_shelter',
                              animalId,
                            )
                            await loadReport()
                          } catch (err) {
                            console.error('Failed to create animal profile', err)
                          } finally {
                            setActionLoading(false)
                          }
                        }}
                      >
                        <HouseSimple size={15} weight="bold" aria-hidden />
                        <span>Admit to shelter</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleStageTransition('dispatched')}
                    >
                      <ArrowCounterClockwise size={15} weight="bold" aria-hidden />
                      <span>Change decision</span>
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {status === 'cancelled' && (
              <div className="split-btn-group">
                <button
                  type="button"
                  className="btn-brand-amber btn-main pressable"
                  onClick={() => handleStageTransition('logged')}
                  disabled={actionLoading}
                >
                  <ArrowCounterClockwise size={16} weight="bold" aria-hidden />
                  <span className="btn-text-full">
                    {isCruelty ? 'Reopen Complaint' : 'Reopen as Logged'}
                  </span>
                  <span className="btn-text-mobile">Reopen</span>
                </button>
                <button
                  type="button"
                  className="btn-toggle pressable"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="More stage actions"
                  aria-label="More stage actions"
                  aria-expanded={isDropdownOpen}
                >
                  <CaretDown size={14} weight="bold" aria-hidden />
                </button>
                {isDropdownOpen && (
                  <div className="dropdown-menu is-open">
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate(`/reports/${report.id}/edit`)
                      }}
                    >
                      <PencilSimple size={15} weight="bold" aria-hidden />
                      <span>Edit report</span>
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleShareTrackingLink}
                    >
                      <ShareNetwork size={15} weight="bold" aria-hidden />
                      <span>
                        {(report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable
                          ? 'Copy tracking link'
                          : 'Share tracking link'}
                      </span>
                    </button>
                    {member?.role === 'admin' && (
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => void handleExportPdf()}
                        disabled={pdfBusy}
                      >
                        <FilePdf size={15} weight="bold" aria-hidden />
                        <span>{pdfBusy ? 'Exporting PDF…' : 'Export PDF'}</span>
                      </button>
                    )}
                    {!isPublicReport && Boolean((report as RescueReport & { is_public_trackable?: number | boolean }).is_public_trackable) && (
                      <button
                        type="button"
                        className="dropdown-item danger"
                        onClick={handleStopSharingLink}
                        disabled={shareLoading}
                      >
                        <LinkBreak size={15} weight="bold" aria-hidden />
                        <span>Stop sharing link</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => handleStageTransition('accepted')}
                    >
                      <CheckCircle size={15} weight="bold" aria-hidden />
                      <span>
                        {isCruelty ? 'Reopen as Investigating' : 'Reopen as Accepted'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Case Header: Unboxed Report ID with Centered Status Badge in the same row */}
        <div className="case-detail-header-unboxed">
          <h1 className="case-hero-id">{report.report_number}</h1>
          <span className={statusBadgeClass}>{statusBadgeLabel}</span>
        </div>
        {pdfNotice ? (
          <p className="field__hint" style={{ marginTop: '-0.5rem', marginBottom: '0.75rem' }}>
            {pdfNotice}
          </p>
        ) : null}
        {pdfError ? (
          <p className="form-error" role="alert" style={{ marginTop: '-0.5rem', marginBottom: '0.75rem' }}>
            {pdfError}
          </p>
        ) : null}

        {isShareModalOpen ? (
          <div
            className="map-lightbox-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Share public tracking link"
            onClick={() => setIsShareModalOpen(false)}
          >
            <div
              className="panel stack"
              style={{ maxWidth: '28rem', width: '100%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Share public tracking link?</h2>
              <p className="muted" style={{ margin: 0 }}>
                Making this report shareable will make its case summary (status, location, photos, and masked reporter details) publicly viewable by anyone with the link.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setIsShareModalOpen(false)}
                  disabled={shareLoading}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={shareLoading}
                  onClick={async () => {
                    setShareLoading(true)
                    try {
                      if (typeof supabase?.rpc === 'function') {
                        const { error: rpcError } = await supabase.rpc(
                          'enable_report_public_tracking',
                          { p_report_id: report.id },
                        )
                        if (rpcError) throw new Error(rpcError.message)
                      }
                      if (db) {
                        await db
                          .execute(
                            `UPDATE rescue_reports SET is_public_trackable = 1 WHERE id = ?`,
                            [report.id],
                          )
                          .catch(() => {})
                      }
                      const fullUrl = `${window.location.origin}/report/track/${report.report_number}`
                      navigator.clipboard?.writeText(fullUrl).catch(() => {})
                      setReport((prev) =>
                        prev ? ({ ...prev, is_public_trackable: 1 } as any) : prev,
                      )
                      setIsShareModalOpen(false)
                      setToast('Public tracking link copied to clipboard')
                    } catch (err) {
                      setError(
                        err instanceof Error
                          ? err.message
                          : 'Could not enable public tracking.',
                      )
                    } finally {
                      setShareLoading(false)
                    }
                  }}
                >
                  {shareLoading ? 'Enabling...' : 'Make public & copy link'}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Lifecycle Stepper */}
        <ReportPipelineTracker
          report={report}
          outcomeStatus={outcomeStatus}
          onStepClick={(stepNumber) => {
            if (isCruelty && status === 'accepted' && stepNumber === 3) {
              setIsLegalEditingOnly(false)
              setIsLegalModalOpen(true)
            }
          }}
        />

        {/* Intake Facts Grid */}
        <ReportFactsGrid report={report} />

        {/* Legal Action Modal */}
        <LegalActionModal
          isOpen={isLegalModalOpen}
          onClose={() => setIsLegalModalOpen(false)}
          initialNotes={report.legal_notes}
          isEditingOnly={isLegalEditingOnly}
          onSave={async (notes) => {
            if (!db || !report) return
            setActionLoading(true)
            try {
              if (isLegalEditingOnly) {
                await updateReportLegalNotes(db, report.id, notes)
              } else {
                await updateReportStage(db, report.id, 'dispatched', { legalNotes: notes })
              }
              await loadReport()
            } catch (err) {
              console.error('Failed to save legal action notes', err)
            } finally {
              setActionLoading(false)
            }
          }}
        />

        {/* Dismiss / Cancel Report Modal */}
        <DismissReportModal
          isOpen={isDismissModalOpen}
          onClose={() => setIsDismissModalOpen(false)}
          isCruelty={isCruelty}
          onConfirm={async (reason) => {
            if (!db || !report) return
            setActionLoading(true)
            try {
              const isUnclaimedPublic =
                Boolean((report as RescueReport & { is_public_broadcast?: number | boolean }).is_public_broadcast) &&
                !report.org_id
              if (isUnclaimedPublic && member?.orgId) {
                await declinePublicReport(report.id, member.orgId, reason)
                navigate('/reports')
                return
              }
              await updateReportStage(db, report.id, 'cancelled', { dismissalReason: reason })
              await loadReport()
            } catch (err) {
              console.error('Failed to dismiss report', err)
            } finally {
              setActionLoading(false)
            }
          }}
        />
      </div>
      <MoraleToast message={toast} onDone={() => setToast(null)} />
    </div>
  )
}
