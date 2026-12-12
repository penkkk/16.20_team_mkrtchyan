import type { PropsWithChildren } from 'react'
import { PageLayout } from '@/components/page-layout'

export function AuthLayout({ children }: PropsWithChildren) {
  return (
    <PageLayout mainClassName="grid max-w-6xl place-items-center">
      {children}
    </PageLayout>
  )
}
