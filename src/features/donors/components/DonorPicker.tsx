import { useEffect, useState } from 'react'
import { X } from '@phosphor-icons/react'
import type { SanctuaryDb } from '@/shared/lib/db'
import { searchDonors } from '@/features/donors/domain/donors'
import { Button } from '@/shared/ui/Button'

type DonorPickerProps = {
  db: SanctuaryDb
  orgId: string
  donorId: string
  donorLabel: string
  onPick: (id: string, label: string) => void
  onClear: () => void
}

export function DonorPicker({
  db,
  orgId,
  donorId,
  donorLabel,
  onPick,
  onClear,
}: DonorPickerProps) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<{ id: string; label: string }[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (donorId || !query.trim()) {
      setOptions([])
      setBusy(false)
      return
    }
    let cancelled = false
    setBusy(true)
    const handle = window.setTimeout(() => {
      void searchDonors(db, orgId, query)
        .then((rows) => {
          if (cancelled) return
          setOptions(
            rows.slice(0, 8).map((row) => ({
              id: row.id,
              label: row.display_name ?? '',
            })),
          )
        })
        .catch((err) => {
          console.warn('Donor search failed', err)
          if (!cancelled) setOptions([])
        })
        .finally(() => {
          if (!cancelled) setBusy(false)
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [db, orgId, query, donorId])

  return (
    <div className="field">
      <span>
        Link to a donor
        <span className="field__hint"> · optional</span>
      </span>
      {donorId ? (
        <div className="animal-pick animal-pick--selected">
          <span>{donorLabel}</span>
          <Button
            type="button"
            variant="ghost"
            className="btn--icon"
            aria-label="Remove linked donor"
            onClick={onClear}
          >
            <X size={18} weight="bold" aria-hidden />
          </Button>
        </div>
      ) : (
        <>
          <input
            placeholder="Search by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search donor to link"
            autoComplete="off"
          />
          {busy ? (
            <p className="muted" style={{ margin: 0 }}>
              Searching…
            </p>
          ) : null}
          {options.length > 0 ? (
            <ul className="animal-suggest" role="listbox" aria-label="Matching donors">
              {options.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    role="option"
                    className="animal-suggest__item"
                    onClick={() => {
                      onPick(o.id, o.label)
                      setQuery('')
                      setOptions([])
                    }}
                  >
                    {o.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : query.trim() && !busy ? (
            <p className="muted" style={{ margin: 0 }}>
              No donors match that search.
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
