import { createFileRoute } from '@tanstack/react-router'
import { ProfilePage } from '@/features/profile/ui/profile-page'

export const Route = createFileRoute('/profile')({
  component: ProfilePage,
})
