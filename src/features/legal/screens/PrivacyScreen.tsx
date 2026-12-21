import { PRIVACY_POLICY } from '@/features/legal/legalCopy'
import { LegalDocumentScreen } from '@/features/legal/screens/LegalDocumentScreen'

export function PrivacyScreen() {
  return <LegalDocumentScreen document={PRIVACY_POLICY} currentPath="/privacy" />
}
