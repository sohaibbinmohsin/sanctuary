export const LOSS_REPORTS_VIEWER_EMAIL = 'sohaibbinmohsin@gmail.com'

export function canViewLossReports(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === LOSS_REPORTS_VIEWER_EMAIL
}
