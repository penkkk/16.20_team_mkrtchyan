import { createFileRoute, redirect } from '@tanstack/react-router'
import { getCurrentUser } from '@/features/auth/api/auth-api'
import { ReaderPage } from '@/features/reader/ui/reader-page'

export const Route = createFileRoute('/reader/$bookId')({
  beforeLoad: async () => {
    const user = await getCurrentUser()
    if (!user) throw redirect({ to: '/login' })
    return { readerIsAdmin: user.role === 'admin' }
  },
  component: ReaderRoute,
})

function ReaderRoute() {
  const { bookId } = Route.useParams()
  const { readerIsAdmin } = Route.useRouteContext()
  return <ReaderPage bookId={bookId} isAdmin={readerIsAdmin} key={bookId} />
}
