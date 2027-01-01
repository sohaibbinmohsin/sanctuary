import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '@/shared/lib/supabase'
import { getLossReport, listLossReports } from '@/features/reports/domain/lossReports'

function mockSessionEmail(email: string | null) {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({
    data: {
      session: email ? ({ user: { email } } as never) : null,
    },
    error: null,
  })
}

describe('lossReports domain access', () => {
  beforeEach(() => {
    vi.mocked(supabase.from).mockClear()
  })

  it('lets sohaibbinmohsin@gmail.com query loss reports', async () => {
    mockSessionEmail('sohaibbinmohsin@gmail.com')
    await expect(listLossReports()).resolves.toEqual([])
    expect(supabase.from).toHaveBeenCalledWith('loss_reports')
  })

  it('does not query loss report tables for another signed-in account', async () => {
    mockSessionEmail('other.staff@example.com')
    await expect(listLossReports()).rejects.toThrow(/not available/i)
    await expect(getLossReport('loss-1')).rejects.toThrow(/not available/i)
    expect(supabase.from).not.toHaveBeenCalled()
  })
})
