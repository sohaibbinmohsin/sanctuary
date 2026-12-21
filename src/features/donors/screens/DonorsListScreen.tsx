import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { HandHeart } from '@phosphor-icons/react'
import { useDb } from '@/shared/hooks/useDb'
import { useCurrentMember } from '@/shared/hooks/useCurrentMember'
import { listDonors, type DonorListRow } from '@/features/donors/domain/donors'
import { formatCurrency } from '@/features/ledger/domain/ledger'
import { PageHeader } from '@/shared/ui/PageHeader'
import { Button } from '@/shared/ui/Button'
import { EmptyState } from '@/shared/ui/EmptyState'

export function DonorsListScreen() {
  const db = useDb()
  const { member } = useCurrentMember()
  const [rows, setRows] = useState<DonorListRow[]>([])
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!db || !member) return
    void listDonors(db, member.orgId).then(setRows)
  }, [db, member])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) =>
      (row.display_name ?? '').toLowerCase().includes(q),
    )
  }, [rows, query])

  return (
    <section className={rows.length === 0 ? 'screen screen--empty' : 'screen'}>
      <PageHeader
        title="Donors"
        subtitle="monthly commitments for this shelter."
        actions={
          rows.length > 0 ? (
            <Button to="/donors/new" variant="accent">
              Add donor
            </Button>
          ) : undefined
        }
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={<HandHeart size={28} weight="duotone" />}
          title="No donors yet"
          body="Add a monthly commitment to start the list."
          actionLabel="Add donor"
          actionTo="/donors/new"
        />
      ) : (
        <>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name"
            aria-label="Search donors"
          />
          <div className="panel">
            {visible.map((row) => (
              <Link
                key={row.id}
                to={`/donors/${row.id}`}
                className="list-item list-item--row"
              >
                <div className="list-item__body">
                  <strong>{row.display_name}</strong>
                  <div className="muted">
                    <span>{row.membership_type_label?.trim() || '—'}</span>
                    {' · '}
                    {row.monthly_amount_cents
                      ? formatCurrency(
                          row.monthly_amount_cents,
                          member?.currency,
                        )
                      : '—'}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
