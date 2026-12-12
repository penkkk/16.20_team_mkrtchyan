import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { SiteHeader } from '@/components/site-header'
import { cn } from '@/lib/utils'

export function PageLayout({ children, mainClassName, mainId = 'main-content' }: { children: ReactNode; mainClassName?: string; mainId?: string }) {
  return (
    <div className="relative isolate flex min-h-svh flex-col bg-background text-foreground">
      <div aria-hidden="true" className="home-background pointer-events-none absolute inset-0 -z-10" />
      <a className="sr-only z-30 bg-background p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2" href={`#${mainId}`}>К содержимому</a>
      <SiteHeader />
      <main className={cn('mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14', mainClassName)} id={mainId} tabIndex={-1}>{children}</main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t-2 border-border px-5 py-6 text-xs text-muted-foreground sm:px-8">
        <span>ITLib / Библиотека знаний в мире IT</span>
        <Link className="underline-offset-4 hover:underline" to="/">На главную ↑</Link>
      </footer>
    </div>
  )
}
