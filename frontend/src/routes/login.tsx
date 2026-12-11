import { createFileRoute } from '@tanstack/react-router'
import { LoginPage } from '@/features/auth/ui/login-page'
import { parseAuthSearch } from '@/features/auth/model/auth-search'

export const Route = createFileRoute('/login')({
  validateSearch: parseAuthSearch,
  component: LoginRoute,
})

function LoginRoute() {
  const { redirect } = Route.useSearch()
  return <LoginPage redirectTo={redirect} />
}
