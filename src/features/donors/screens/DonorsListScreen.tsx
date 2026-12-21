import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
  const navigate = useNavigate()
  const { member } = useCurrentMember()
  const [rows, setRows] = useState<DonorListRow[] | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const dbRef = useRef(db)
  const memberRef = useRef(member)
  dbRef.current = db
  memberRef.current = member
  const orgId = member?.orgId ?? null
  const dbReady = Boolean(db)

  useEffect(() => {
    const currentDb = dbRef.current
    const currentMember = memberRef.current
    if (!currentDb || !currentMember) return
    let cancelled = false
    setError(null)
    void listDonors(currentDb, currentMember.orgId)
      .then((loaded) => {
        if (!cancelled) setRows(loaded)
      })
      .catch(() => {
        if (cancelled) return
        setRows([])
        setError('Could not load donors.')
      })
    return () => {
      cancelled = true
    }
  }, [dbReady, orgId])

  const loaded = rows !== null
  const list = rows ?? []

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter((row) =>
      (row.display_name ?? '').toLowerCase().includes(q),
    )
  }, [list, query])

  return (
    <section
      className={
        loaded && !error && list.length === 0
          ? 'screen screen--empty'
          : 'screen'
      }
    >
      <PageHeader
        title="Donors"
        subtitle="Monthly commitments for this shelter."
        actions={
          list.length > 0 ? (
            <Button to="/donors/new" variant="accent">
              Add donor
            </Button>
          ) : undefined
        }
      />
      {error ? <p className="form-error">{error}</p> : null}
      {!loaded ? null : error ? null : list.length === 0 ? (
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
          {visible.length === 0 ? (
            <p className="muted">No donors match that name.</p>
          ) : (
            <div className="donors-table-wrap">
              <table className="donors-table" aria-label="Donors">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Membership type</th>
                    <th scope="col">Monthly amount</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const typeLabel = row.membership_type_label?.trim() || '—'
                    const amountLabel = row.monthly_amount_cents
                      ? formatCurrency(
                          row.monthly_amount_cents,
                          member?.currency,
                        )
                      : '—'
                    return (
                      <tr
                        key={row.id}
                        className="donors-table__row"
                        onClick={() => navigate(`/donors/${row.id}`)}
                      >
                        <td>
                          <Link
                            to={`/donors/${row.id}`}
                            className="donors-table__name"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {row.display_name}
                          </Link>
                        </td>
                        <td>{typeLabel}</td>
                        <td className="donors-table__amount">{amountLabel}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
