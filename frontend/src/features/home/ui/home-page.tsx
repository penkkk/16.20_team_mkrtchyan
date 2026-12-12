import { HomeBackground } from './home-background'
import { SiteHeader } from '@/components/site-header'
import { HomeHero } from './home-hero'
import { HomeAccess } from './home-access'
import { Featured } from './home-featured'
import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer'

export function HomePage() {
  return (
    <>
      <main className="isolate relative min-h-svh overflow-hidden bg-background text-foreground">
        <HomeBackground />
        <SiteHeader floating />
        <HomeHero />
        <Featured />
        <HomeAccess />
      </main>
      <HalftoneWordmarkFooter
        height="clamp(420px, 46vw, 560px)"
        meta={`© ${new Date().getFullYear()} · Библиотека знаний в мире IT`}
      />
    </>
  )
}
