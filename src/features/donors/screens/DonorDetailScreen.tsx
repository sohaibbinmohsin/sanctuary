import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDb } from '@/shared/hooks/useDb'
import { useCurrentMember } from '@/shared/hooks/useCurrentMember'
import {
  archiveDonor,
  getDonor,
  type DonorDetailRow,
} from '@/features/donors/domain/donors'
import {
  listReceivedMonths,
  monthsForDetail,
  toggleReceivedMonth,
} from '@/features/donors/domain/receivedMonths'
import {
  formatCurrency,
  listGiftsForDonor,
} from '@/features/ledger/domain/ledger'
import { PageHeader } from '@/shared/ui/PageHeader'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/Field'
import { useConfirm } from '@/shared/ui/ConfirmDialog'

export function DonorDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const db = useDb()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const { member } = useCurrentMember()
  const [donor, setDonor] = useState<DonorDetailRow | null>(null)
  const [missing, setMissing] = useState(false)
  const [months, setMonths] = useState<string[]>([])
  const [gifts, setGifts] = useState<
    Awaited<ReturnType<typeof listGiftsForDonor>>
  >([])
  const [toggleError, setToggleError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [archiveError, setArchiveError] = useState<string | null>(null)
  const [monthToMark, setMonthToMark] = useState('')
  const dbRef = useRef(db)
  const memberRef = useRef(member)
  dbRef.current = db
  memberRef.current = member
  const orgId = member?.orgId ?? null
  const dbReady = Boolean(db)

  async function reload(isCancelled: () => boolean = () => false) {
    const currentDb = dbRef.current
    const currentMember = memberRef.current
    if (!currentDb || !currentMember || !id) return
    try {
      const row = await getDonor(currentDb, id)
      if (isCancelled()) return
      if (!row || row.org_id !== currentMember.orgId) {
        setDonor(null)
        setMissing(true)
        setLoadError(null)
        return
      }
      setMissing(false)
      setLoadError(null)
      setDonor(row)
      const received = await listReceivedMonths(currentDb, id)
      if (isCancelled()) return
      setMonths(received)
      if (currentMember.hasModule('ledger')) {
        const linked = await listGiftsForDonor(
          currentDb,
          currentMember.orgId,
          id,
        )
        if (isCancelled()) return
        setGifts(linked)
      } else {
        setGifts([])
      }
    } catch {
      if (isCancelled()) return
      setDonor(null)
      setLoadError('Could not load donor.')
    }
  }

  useEffect(() => {
    let cancelled = false
    setMissing(false)
    setDonor(null)
    setMonths([])
    setGifts([])
    setToggleError(null)
    setLoadError(null)
    setArchiveError(null)
    setMonthToMark('')
    void reload(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [dbReady, orgId, id])

  if (missing) {
    return (
      <section className="screen">
        <PageHeader
          title="Donor not found"
          backTo="/donors"
          backLabel="Donors"
        />
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="screen">
        <PageHeader title="Donor" backTo="/donors" backLabel="Donors" />
        <p className="form-error">{loadError}</p>
      </section>
    )
  }

  if (!donor || !id) {
    return (
      <section className="screen">
        <PageHeader title="Donors" backTo="/donors" backLabel="Donors" />
      </section>
    )
  }

  const donorId = id
  const unmarkedMonths = monthsForDetail(months).filter(
    (month) => !months.includes(month),
  )

  async function markMonth(month: string) {
    if (!db || !member || !month) return
    try {
      setToggleError(null)
      await toggleReceivedMonth(db, {
        orgId: member.orgId,
        donorId,
        month,
      })
      setMonthToMark('')
      await reload()
    } catch (err) {
      setToggleError(
        err instanceof Error ? err.message : 'Could not update month.',
      )
    }
  }

  return (
    <section className="screen">
      <PageHeader
        title={donor.display_name ?? 'Donor'}
        backTo="/donors"
        backLabel="Donors"
        actions={
          <>
            <Button to={`/donors/${id}/edit`} variant="secondary">
              Edit
            </Button>
            <Button
              type="button"
              variant="danger-outline"
              onClick={() => {
                void (async () => {
                  const ok = await confirm({
                    title: 'Archive this donor?',
                    body: 'The profile leaves the list and the ledger picker. Linked gifts stay linked.',
                    confirmLabel: 'Archive',
                    tone: 'danger',
                  })
                  if (!ok || !db) return
                  try {
                    setArchiveError(null)
                    await archiveDonor(db, id)
                    navigate('/donors')
                  } catch (err) {
                    setArchiveError(
                      err instanceof Error
                        ? err.message
                        : 'Could not archive donor.',
                    )
                  }
                })()
              }}
            >
              Archive
            </Button>
          </>
        }
      />
      {archiveError ? <p className="form-error">{archiveError}</p> : null}
      <div className="panel donor-detail">
        <dl className="donor-detail__fields">
          <div>
            <dt>Membership type</dt>
            <dd>{donor.membership_type_label?.trim() || '—'}</dd>
          </div>
          <div>
            <dt>Monthly amount</dt>
            <dd>
              {donor.monthly_amount_cents
                ? formatCurrency(donor.monthly_amount_cents, member?.currency)
                : '—'}
            </dd>
          </div>
        </dl>
      </div>
      <div className="panel donor-detail">
        <h2>Months received</h2>
        {toggleError ? <p className="form-error">{toggleError}</p> : null}
        {months.length === 0 ? (
          <p className="muted">No months received yet</p>
        ) : (
          months.map((month) => (
            <button
              key={month}
              type="button"
              className="list-item list-item--row check-row"
              aria-pressed={true}
              onClick={() => {
                void markMonth(month)
              }}
            >
              {month} · Received
            </button>
          ))
        )}
        {unmarkedMonths.length > 0 ? (
          <div className="donor-month-mark">
            <SelectField
              label="Mark a month received"
              value={monthToMark}
              placeholder="Choose a month"
              options={unmarkedMonths.map((month) => ({
                value: month,
                label: month,
              }))}
              onChange={setMonthToMark}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!monthToMark}
              onClick={() => {
                void markMonth(monthToMark)
              }}
            >
              Mark received
            </Button>
          </div>
        ) : null}
      </div>
      <div className="panel donor-detail">
        <h2>Linked gifts</h2>
        {!member?.hasModule('ledger') ? (
          <p className="muted">Gifts are recorded in Ledger.</p>
        ) : gifts.length === 0 ? (
          <p className="muted">No gifts linked yet</p>
        ) : (
          gifts.map((gift) => (
            <Link
              key={gift.id}
              to={`/ledger/${gift.id}`}
              className="list-item list-item--row"
            >
              {formatCurrency(gift.amount_cents ?? 0, member.currency)} ·{' '}
              {gift.entry_date} · {gift.category_label}
              {gift.notes ? ` · ${gift.notes}` : ''}
            </Link>
          ))
        )}
      </div>
    </section>
  )
}
