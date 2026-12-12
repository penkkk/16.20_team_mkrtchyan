import { createFileRoute } from '@tanstack/react-router'
import { RegisterPage } from '@/features/auth/ui/register-page'
import { parseAuthSearch } from '@/features/auth/model/auth-search'

export const Route = createFileRoute('/register')({
  validateSearch: parseAuthSearch,
  component: RegisterRoute,
})

function RegisterRoute() {
  const { redirect } = Route.useSearch()
  return <RegisterPage redirectTo={redirect} />
}
