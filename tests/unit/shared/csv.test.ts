import { describe, it, expect } from 'vitest'
import {
  animalsToCsv,
  ledgerToCsv,
  treatmentsToCsv,
  rescueReportsToCsv,
  checklistsToCsv,
  animalRelationshipsToCsv,
  donorsToCsv,
} from '@/shared/lib/export/csv'

describe('csv export', () => {
  it('escapes quotes and keeps Urdu', () => {
    const csv = animalsToCsv([
      {
        shelter_code: 'TOSC-0001',
        name: 'بلا',
        species: 'cat',
        markings: 'a, b',
        status: 'Intake',
      },
    ])
    expect(csv).toContain('بلا')
    expect(csv).toContain('"a, b"')
    expect(csv.split('\n')[0]).toContain('shelter_code')
  })

  it('escapes embedded quotes in treatments', () => {
    const csv = treatmentsToCsv([
      {
        shelter_code: 'TOSC-0001',
        treated_at: '2026-08-05',
        treatment_type: 'meds',
        notes: 'said "ok"',
      },
    ])
    expect(csv).toContain('"said ""ok"""')
  })

  it('includes ledger amount cents', () => {
    const csv = ledgerToCsv([
      {
        entry_date: '2026-08-05',
        direction: 'out',
        category: 'Food',
        amount_cents: 150000,
        notes: null,
        shelter_code: null,
      },
    ])
    expect(csv).toContain('150000')
  })

  it('exports rescue reports with full unredacted PII and Urdu text', () => {
    const csv = rescueReportsToCsv([
      {
        report_number: 'PR-2026-0001',
        status: 'logged',
        category: 'injured',
        species: 'dog',
        life_stage: 'adult',
        animal_count: 1,
        group_breakdown: null,
        chief_complaint: 'زخمی کتا, سڑک پر',
        intake_source: 'public',
        transport_type: 'ambulance',
        disposition_type: null,
        location_area: 'Model Town',
        location_landmark: 'Near Park',
        city: 'Lahore',
        latitude: 31.48,
        longitude: 74.32,
        reporter_name: 'علی خان',
        reporter_phone: '03001234567',
        reporter_cnic: '35202-1234567-1',
        legal_notes: null,
        dismissal_reason: null,
        stage_logged_at: '2026-12-16T08:00:00Z',
        stage_accepted_at: null,
        stage_dispatched_at: null,
        stage_attended_at: null,
        linked_animal_codes: 'TOSC-0001',
        photo_count: 2,
        archived: 0,
        created_at: '2026-12-16T08:00:00Z',
        updated_at: '2026-12-16T08:00:00Z',
      },
    ])
    expect(csv).toContain('PR-2026-0001')
    expect(csv).toContain('"زخمی کتا, سڑک پر"')
    expect(csv).toContain('03001234567')
    expect(csv).toContain('35202-1234567-1')
    expect(csv.split('\n')[0]).toContain('reporter_cnic')
  })

  it('exports checklists and animal relationships', () => {
    const checksCsv = checklistsToCsv([
      {
        check_date: '2026-12-16',
        shelter_code: 'TOSC-0001',
        animal_name: 'Sheru',
        checked_at: '2026-12-16T07:00:00Z',
        checked_by: 'u-1',
      },
    ])
    expect(checksCsv).toContain('Sheru')
    expect(checksCsv).toContain('TOSC-0001')
    expect(checksCsv).toContain('u-1')

    const relCsv = animalRelationshipsToCsv([
      {
        shelter_code: 'TOSC-0001',
        related_shelter_code: 'TOSC-0002',
        relationship_type: 'mother_of',
        created_at: '2026-12-16T07:00:00Z',
      },
    ])
    expect(relCsv).toContain('mother_of')
  })

  it('exports donor display name and received months', () => {
    const csv = donorsToCsv([
      {
        display_name: 'Member A',
        membership_type: 'Type One',
        monthly_amount_cents: 500000,
        currency: 'PKR',
        archived: 0,
        received_months: '2026-11;2026-12',
      },
    ])
    expect(csv.split('\n')[0]).toContain('display_name')
    expect(csv).toContain('Member A')
    expect(csv).toContain('2026-11;2026-12')
  })
})

