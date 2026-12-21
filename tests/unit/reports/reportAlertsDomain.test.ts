import { describe, it, expect } from 'vitest'
import {
  ALERT_RECIPIENT_ROLES,
  PENDING_ALERT_HOURS,
  isPendingReportStatus,
  pendingAlertKindsDue,
  reportAlertCopy,
  shouldReceiveReportAlerts,
} from '@/features/reports/domain/reportAlerts'

describe('reportAlerts domain', () => {
  it('treats New reports and In progress statuses as pending', () => {
    expect(isPendingReportStatus('logged')).toBe(true)
    expect(isPendingReportStatus('accepted')).toBe(true)
    expect(isPendingReportStatus('dispatched')).toBe(true)
    expect(isPendingReportStatus('attended')).toBe(false)
    expect(isPendingReportStatus('cancelled')).toBe(false)
  })

  it('sends pending reminders at 2 hours and 6 hours from when the case was logged', () => {
    expect(PENDING_ALERT_HOURS).toEqual([2, 6])
    expect(pendingAlertKindsDue({ ageHours: 1.9, alreadySent: [] })).toEqual([])
    expect(pendingAlertKindsDue({ ageHours: 2, alreadySent: [] })).toEqual(['pending_2h'])
    expect(
      pendingAlertKindsDue({ ageHours: 5.9, alreadySent: ['pending_2h'] }),
    ).toEqual([])
    expect(
      pendingAlertKindsDue({ ageHours: 6, alreadySent: ['pending_2h'] }),
    ).toEqual(['pending_6h'])
    expect(
      pendingAlertKindsDue({
        ageHours: 8,
        alreadySent: ['pending_2h', 'pending_6h'],
      }),
    ).toEqual([])
  })

  it('sends a missed 2 hour reminder together with the 6 hour reminder', () => {
    expect(pendingAlertKindsDue({ ageHours: 6.1, alreadySent: [] })).toEqual([
      'pending_2h',
      'pending_6h',
    ])
  })

  it('limits recipients to organization admin and staff', () => {
    expect(ALERT_RECIPIENT_ROLES).toEqual(['admin', 'staff'])
    expect(shouldReceiveReportAlerts('admin')).toBe(true)
    expect(shouldReceiveReportAlerts('staff')).toBe(true)
    expect(shouldReceiveReportAlerts('volunteer')).toBe(false)
  })

  it('builds push copy from report number and species without reporter fields', () => {
    const copy = reportAlertCopy({
      kind: 'new',
      reportNumber: 'PLAY-R12',
      species: 'dog',
    })
    expect(copy.title).toMatch(/new report/i)
    expect(copy.body).toContain('PLAY-R12')
    expect(copy.body.toLowerCase()).toContain('dog')
    expect(copy.url).toBe('/reports')
    expect(JSON.stringify(copy)).not.toMatch(/reporter|phone|cnic/i)

    const pending = reportAlertCopy({
      kind: 'pending_2h',
      reportNumber: 'PLAY-R12',
      species: 'cat',
    })
    expect(pending.title).toMatch(/pending/i)
    expect(pending.body).toContain('2 hours')
    expect(pending.url).toBe('/reports')
  })
})
