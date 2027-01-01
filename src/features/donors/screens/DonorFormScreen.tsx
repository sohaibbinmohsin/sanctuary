import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useDb } from '@/shared/hooks/useDb'
import { useCurrentMember } from '@/shared/hooks/useCurrentMember'
import {
  createDonor,
  getDonor,
  updateDonor,
} from '@/features/donors/domain/donors'
import { listMembershipTypes } from '@/features/donors/domain/membershipTypes'
import { toCents } from '@/features/ledger/domain/ledger'
import { PageHeader } from '@/shared/ui/PageHeader'
import { Button } from '@/shared/ui/Button'
import { SelectField, TextField } from '@/shared/ui/Field'
import { AnimalLoader } from '@/shared/ui/AnimalLoader'
import type { MembershipTypeRecord } from '@/features/sync/powersync/schema'

function mergeArchivedType(
  types: MembershipTypeRecord[],
  archived: MembershipTypeRecord | null,
): MembershipTypeRecord[] {
  if (!archived || types.some((t) => t.id === archived.id)) return types
  return [...types, archived]
}

export function DonorFormScreen() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const db = useDb()
  const navigate = useNavigate()
  const { member } = useCurrentMember()
  const [types, setTypes] = useState<MembershipTypeRecord[]>([])
  const [name, setName] = useState('')
  const [typeId, setTypeId] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(isEdit)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const archivedTypeRef = useRef<MembershipTypeRecord | null>(null)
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
    void listMembershipTypes(currentDb, currentMember.orgId).then((loaded) => {
      setTypes(mergeArchivedType(loaded, archivedTypeRef.current))
    })
  }, [dbReady, orgId])

  useEffect(() => {
    const currentDb = dbRef.current
    const currentMember = memberRef.current
    if (!currentDb || !currentMember || !id) {
      setLoading(false)
      setMissing(false)
      setLoadError(null)
      archivedTypeRef.current = null
      return
    }
    let cancelled = false
    setLoading(true)
    setMissing(false)
    setLoadError(null)
    archivedTypeRef.current = null
    void getDonor(currentDb, id)
      .then((donor) => {
        if (cancelled) return
        if (!donor || donor.org_id !== currentMember.orgId) {
          setMissing(true)
          setLoading(false)
          return
        }
        setName(donor.display_name ?? '')
        setTypeId(donor.membership_type_id ?? '')
        setAmount(
          donor.monthly_amount_cents
            ? String(donor.monthly_amount_cents / 100)
            : '',
        )
        if (donor.membership_type_id) {
          const archived: MembershipTypeRecord = {
            id: donor.membership_type_id,
            org_id: currentMember.orgId,
            label: donor.membership_type_label ?? 'Archived type',
            archived: 1,
            created_at: donor.created_at,
          }
          archivedTypeRef.current = archived
          setTypes((prev) => mergeArchivedType(prev, archived))
        }
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoadError('Could not load donor.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [dbReady, orgId, id])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!db || !member || missing) return
    if (!name.trim()) {
      setError('Enter a donor name.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const monthlyAmountCents = amount.trim()
        ? toCents(Number(amount))
        : null
      if (isEdit && id) {
        await updateDonor(db, id, {
          orgId: member.orgId,
          displayName: name,
          membershipTypeId: typeId || null,
          monthlyAmountCents,
          currency: member.currency,
        })
        navigate(`/donors/${id}`)
      } else {
        const created = await createDonor(db, {
          orgId: member.orgId,
          displayName: name,
          membershipTypeId: typeId || null,
          monthlyAmountCents,
          currency: member.currency,
        })
        navigate(`/donors/${created.id}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="screen">
        <AnimalLoader label="Loading donor…" />
      </section>
    )
  }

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
        <PageHeader
          title="Edit donor"
          backTo="/donors"
          backLabel="Donors"
        />
        <p className="form-error">{loadError}</p>
      </section>
    )
  }

  return (
    <section className="screen screen--sticky-footer">
      <PageHeader
        title={isEdit ? 'Edit donor' : 'Add donor'}
        backTo={isEdit && id ? `/donors/${id}` : '/donors'}
        backLabel="Donors"
      />
      <form className="stack stack--loose" onSubmit={onSubmit}>
        <div className="panel stack">
          <TextField
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <SelectField
            label="Membership type"
            value={typeId}
            options={[
              { value: '', label: 'None' },
              ...types.map((t) => ({ value: t.id, label: t.label ?? '' })),
            ]}
            onChange={setTypeId}
          />
          <TextField
            label={`Monthly amount (${member?.currency || 'PKR'})`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="optional"
          />
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        <Button type="submit" variant="accent" block disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </section>
  )
}
