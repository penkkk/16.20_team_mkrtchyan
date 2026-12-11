import { createFileRoute, redirect } from '@tanstack/react-router'
import { getCurrentUser } from '@/features/auth/api/auth-api'
import { AdminPage } from '@/features/admin/ui/admin-page'

export const Route = createFileRoute('/admin')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser()
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } })
    if (user.role !== 'admin') throw redirect({ to: '/' })
  },
  component: AdminPage,
})
