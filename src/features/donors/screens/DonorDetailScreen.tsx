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
    const row = await getDonor(currentDb, id)
    if (isCancelled()) return
    if (!row || row.org_id !== currentMember.orgId) {
      setDonor(null)
      setMissing(true)
      return
    }
    setMissing(false)
    setDonor(row)
    const received = await listReceivedMonths(currentDb, id)
    if (isCancelled()) return
    setMonths(received)
    if (currentMember.hasModule('ledger')) {
      const linked = await listGiftsForDonor(currentDb, currentMember.orgId, id)
      if (isCancelled()) return
      setGifts(linked)
    } else {
      setGifts([])
    }
  }

  useEffect(() => {
    let cancelled = false
    setMissing(false)
    setDonor(null)
    setMonths([])
    setGifts([])
    setToggleError(null)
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

  if (!donor || !id) {
    return (
      <section className="screen">
        <PageHeader title="Donors" backTo="/donors" backLabel="Donors" />
      </section>
    )
  }

  const monthKeys = monthsForDetail(months)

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
                  await archiveDonor(db, id)
                  navigate('/donors')
                })()
              }}
            >
              Archive
            </Button>
          </>
        }
      />
      <div className="panel stack">
        <p>
          Membership type:{' '}
          <span>{donor.membership_type_label?.trim() || '—'}</span>
        </p>
        <p>
          Monthly amount:{' '}
          {donor.monthly_amount_cents
            ? formatCurrency(donor.monthly_amount_cents, member?.currency)
            : '—'}
        </p>
      </div>
      <div className="panel stack">
        <h2>Months received</h2>
        {toggleError ? <p className="form-error">{toggleError}</p> : null}
        {monthKeys.map((month) => {
          const received = months.includes(month)
          return (
            <button
              key={month}
              type="button"
              className="list-item list-item--row check-row"
              aria-pressed={received}
              onClick={() => {
                if (!db || !member) return
                void (async () => {
                  try {
                    setToggleError(null)
                    await toggleReceivedMonth(db, {
                      orgId: member.orgId,
                      donorId: id,
                      month,
                    })
                    await reload()
                  } catch (err) {
                    setToggleError(
                      err instanceof Error
                        ? err.message
                        : 'Could not update month.',
                    )
                  }
                })()
              }}
            >
              {month} · {received ? 'Received' : 'Not received'}
            </button>
          )
        })}
      </div>
      <div className="panel stack">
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
