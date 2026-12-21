import { useEffect, useState } from 'react'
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

  async function reload() {
    if (!db || !member || !id) return
    const row = await getDonor(db, id)
    if (!row || row.org_id !== member.orgId) {
      setMissing(true)
      return
    }
    setDonor(row)
    setMonths(await listReceivedMonths(db, id))
    if (member.hasModule('ledger')) {
      setGifts(await listGiftsForDonor(db, member.orgId, id))
    } else {
      setGifts([])
    }
  }

  useEffect(() => {
    void reload()
  }, [db, member, id])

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
        {monthKeys.map((month) => {
          const received = months.includes(month)
          return (
            <button
              key={month}
              type="button"
              className="check-row"
              onClick={() => {
                if (!db || !member) return
                void toggleReceivedMonth(db, {
                  orgId: member.orgId,
                  donorId: id,
                  month,
                }).then(() => reload())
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
            <Link key={gift.id} to={`/ledger/${gift.id}`}>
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
