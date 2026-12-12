import { createFileRoute, redirect } from '@tanstack/react-router'
import { getCurrentUser } from '@/features/auth/api/auth-api'
import { ReaderPage } from '@/features/reader/ui/reader-page'
import { parseReaderSearch } from '@/features/reader/model/reader-search'

export const Route = createFileRoute('/reader/$bookId')({
  validateSearch: parseReaderSearch,
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser()
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } })
    return { readerIsAdmin: user.role === 'admin' }
  },
  component: ReaderRoute,
})

function ReaderRoute() {
  const { bookId } = Route.useParams()
  const { readerIsAdmin } = Route.useRouteContext()
  const { page } = Route.useSearch()
  return <ReaderPage bookId={bookId} isAdmin={readerIsAdmin} key={bookId} page={page} />
}
