import { createFileRoute } from '@tanstack/react-router'
import { AboutPage } from '@/features/about/ui/about-page'

export const Route = createFileRoute('/about')({
  component: AboutPage,
})
