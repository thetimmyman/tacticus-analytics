import { ErrorCodeDocumentation } from './ErrorCodeDocumentation'

export const metadata = {
  title: 'Error code reference | Tacticus Analytics',
  description:
    'Search by error name, number or HTTP status and find the next step.'
}

export default function ErrorCodesPage() {
  return <ErrorCodeDocumentation />
}
