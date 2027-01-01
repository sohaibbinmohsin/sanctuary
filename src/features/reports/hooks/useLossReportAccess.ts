import { useEffect, useState } from 'react'
import { supabase } from '@/shared/lib/supabase'
import { canViewLossReports } from '@/features/reports/domain/lossReportAccess'

export function useLossReportAccess(): { allowed: boolean; loading: boolean } {
  const [allowed, setAllowed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    void (async () => {
      try {
        const result = await supabase.auth.getSession?.()
        if (!mounted) return
        setAllowed(canViewLossReports(result?.data?.session?.user?.email))
      } catch {
        if (!mounted) return
        setAllowed(false)
      } finally {
        if (mounted) setLoading(false)
      }
    })()

    const subscription = supabase.auth.onAuthStateChange?.((_event, session) => {
      if (!mounted) return
      setAllowed(canViewLossReports(session?.user?.email))
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription?.data.subscription.unsubscribe()
    }
  }, [])

  return { allowed, loading }
}
