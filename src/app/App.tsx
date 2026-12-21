import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Providers, hasActiveSession } from '@/app/providers'
import { AppShell } from '@/app/router'
import { LoginScreen } from '@/features/auth/LoginScreen'
import { LandingScreen } from '@/features/landing/LandingScreen'
import { PublicShelterScreen } from '@/features/public/screens/PublicShelterScreen'
import { PublicReportScreen } from '@/features/reports/screens/PublicReportScreen'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'
import { PrivacyScreen } from '@/features/legal/screens/PrivacyScreen'
import { TermsScreen } from '@/features/legal/screens/TermsScreen'
import { PublicLossReportScreen } from '@/features/reports/screens/PublicLossReportScreen'
import { PublicLossReportReceivedScreen } from '@/features/reports/screens/PublicLossReportReceivedScreen'
import { isPlaygroundPath } from '@/features/playground/mode'
import { isReservedPublicSlug } from '@/shared/lib/public/slug'
import { supabase, supabaseConfigured } from '@/shared/lib/supabase'
import { SplashScreen } from '@/shared/ui/SplashScreen'


const playground = isPlaygroundPath(window.location.pathname)

const APP_ROOTS = new Set([
  '',
  'report',
  'privacy',
  'terms',
  'reports',
  'animals',
  'ledger',
  'donors',
  'dashboard',
  'settings',
  'checklist',
  'uploads',
  'onboarding',
])

/**
 * Signed-in staff may still want to preview a donor-facing `/{slug}` page.
 * Renders the app shell for known app paths, and the public page otherwise.
 */
function PublicSlugOrApp() {
  const location = useLocation()
  const firstSegment = location.pathname.split('/')[1] ?? ''

  if (isReservedPublicSlug(firstSegment) || APP_ROOTS.has(firstSegment)) {
    return <AppShell />
  }

  // The signed-in route is `/*`, so there is no `:slug` param to read.
  return <PublicShelterScreen slug={firstSegment} />
}

export default function App() {
  const [ready, setReady] = useState(playground)
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    if (playground) return

    let mounted = true
    void (async () => {
      const session = await hasActiveSession()
      if (mounted) {
        setSignedIn(session)
        setReady(true)
      }
    })()

    if (!supabaseConfigured) {
      return () => {
        mounted = false
      }
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session))
    })

    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [])

  let tree
  if (!ready) {
    tree = <SplashScreen />
  } else if (playground) {
    tree = (
      <Providers sessionReady={false} playground>
        <BrowserRouter basename="/playground">
          <AppShell />
        </BrowserRouter>
      </Providers>
    )
  } else {
    tree = (
      <Providers sessionReady={signedIn}>
        <BrowserRouter>
          {signedIn ? (
            <Routes>
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route
                path="/report"
                element={
                  <>
                    <AppShell />
                    <PublicReportScreen />
                  </>
                }
              />
              <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
              <Route path="/privacy" element={<PrivacyScreen />} />
              <Route path="/terms" element={<TermsScreen />} />
              <Route
                path="/report/loss"
                element={
                  <>
                    <AppShell />
                    <PublicLossReportScreen />
                  </>
                }
              />
              <Route path="/report/loss/received/:reportNumber" element={<PublicLossReportReceivedScreen />} />
              <Route path="/*" element={<PublicSlugOrApp />} />
            </Routes>
          ) : (
            <Routes>
              <Route path="/" element={<LandingScreen />} />
              <Route
                path="/login"
                element={<LoginScreen onSuccess={() => setSignedIn(true)} />}
              />
              <Route
                path="/report"
                element={
                  <>
                    <LandingScreen />
                    <PublicReportScreen />
                  </>
                }
              />
              <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
              <Route path="/privacy" element={<PrivacyScreen />} />
              <Route path="/terms" element={<TermsScreen />} />
              <Route
                path="/report/loss"
                element={
                  <>
                    <LandingScreen />
                    <PublicLossReportScreen />
                  </>
                }
              />
              <Route path="/report/loss/received/:reportNumber" element={<PublicLossReportReceivedScreen />} />
              <Route path="/:slug" element={<PublicShelterScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </BrowserRouter>
      </Providers>
    )
  }

  return tree
}

