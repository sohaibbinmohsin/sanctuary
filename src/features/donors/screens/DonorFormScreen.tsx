import { type FormEvent, useEffect, useState } from 'react'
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
import type { MembershipTypeRecord } from '@/features/sync/powersync/schema'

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

  useEffect(() => {
    if (!db || !member) return
    void listMembershipTypes(db, member.orgId).then(setTypes)
  }, [db, member])

  useEffect(() => {
    if (!db || !member || !id) return
    void getDonor(db, id).then((donor) => {
      if (!donor || donor.org_id !== member.orgId) return
      setName(donor.display_name ?? '')
      setTypeId(donor.membership_type_id ?? '')
      setAmount(
        donor.monthly_amount_cents
          ? String(donor.monthly_amount_cents / 100)
          : '',
      )
      if (
        donor.membership_type_id &&
        !types.some((t) => t.id === donor.membership_type_id)
      ) {
        setTypes((prev) => [
          ...prev,
          {
            id: donor.membership_type_id!,
            org_id: member.orgId,
            label: donor.membership_type_label ?? 'Archived type',
            archived: 1,
            created_at: donor.created_at,
          },
        ])
      }
    })
  }, [db, member, id, types])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!db || !member) return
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
