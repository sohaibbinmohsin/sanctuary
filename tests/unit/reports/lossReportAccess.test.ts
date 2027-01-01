import { describe, expect, it } from 'vitest'
import {
  LOSS_REPORTS_VIEWER_EMAIL,
  canViewLossReports,
} from '@/features/reports/domain/lossReportAccess'

describe('canViewLossReports', () => {
  it('allows only the signed-in Sanctuary account that may read loss reports', () => {
    expect(canViewLossReports(LOSS_REPORTS_VIEWER_EMAIL)).toBe(true)
    expect(canViewLossReports('SohaibBinMohsin@Gmail.com')).toBe(true)
  })

  it('denies other signed-in accounts and missing emails', () => {
    expect(canViewLossReports('staff@example.com')).toBe(false)
    expect(canViewLossReports('other.staff@shelter.org')).toBe(false)
    expect(canViewLossReports('')).toBe(false)
    expect(canViewLossReports(null)).toBe(false)
    expect(canViewLossReports(undefined)).toBe(false)
  })
})
