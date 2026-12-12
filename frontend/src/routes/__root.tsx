import { Outlet, createRootRoute } from '@tanstack/react-router'
import { NotFoundPage, RouteErrorPage } from '@/components/route-status'

export const Route = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
})
