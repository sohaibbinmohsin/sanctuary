import { describe, it, expect, vi, beforeEach } from 'vitest'
import { declinePublicReport } from '@/features/reports/domain/publicBroadcast'

const rpcMock = vi.fn()

vi.mock('@/shared/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}))

describe('declinePublicReport', () => {
  beforeEach(() => {
    rpcMock.mockReset()
    rpcMock.mockResolvedValue({ data: { declined: true }, error: null })
  })

  it('sends the staff reason with the public decline', async () => {
    await declinePublicReport('rep-1', 'org-1', 'Outside our service area')

    expect(rpcMock).toHaveBeenCalledWith('decline_public_report', {
      p_report_id: 'rep-1',
      p_org_id: 'org-1',
      p_reason: 'Outside our service area',
    })
  })
})
