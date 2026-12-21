import { TERMS_OF_USE } from '@/features/legal/legalCopy'
import { LegalDocumentScreen } from '@/features/legal/screens/LegalDocumentScreen'

export function TermsScreen() {
  return <LegalDocumentScreen document={TERMS_OF_USE} currentPath="/terms" />
}
