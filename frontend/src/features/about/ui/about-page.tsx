import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpenText, KeyRound, Search } from 'lucide-react'
import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer'
import { buttonVariants } from '@/components/ui/button'
import { HomeBackground } from '@/features/home/ui/home-background'
import { SiteHeader } from '@/components/site-header'

const steps = [
  {
    number: '01',
    icon: Search,
    title: 'Найдите книгу',
    description: 'Ищите по названию, автору или теме. В каталоге сразу видно, как открыть книгу.',
  },
  {
    number: '02',
    icon: KeyRound,
    title: 'Получите доступ',
    description: 'Войдите в аккаунт. Для книг по подписке нужен активный доступ.',
  },
  {
    number: '03',
    icon: BookOpenText,
    title: 'Читайте онлайн',
    description: 'Открывайте PDF в читалке прямо в браузере и возвращайтесь к нужной теме.',
  },
] as const

export function AboutPage() {
  return (
    <>
      <main className="relative isolate overflow-hidden bg-background text-foreground">
        <HomeBackground />
        <SiteHeader floating />

        <section className="relative z-10 mx-auto grid w-full max-w-6xl gap-12 px-6 pb-20 pt-36 sm:px-10 sm:pt-40 lg:min-h-[42rem] lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] lg:items-center lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
              ITLib / О библиотеке
            </p>
            <h1 className="pixel-heading mt-6 max-w-3xl text-balance text-4xl font-medium leading-[1.25] sm:text-5xl lg:text-6xl">
              Книги по IT в одном месте
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              ITLib помогает находить книги для учёбы и работы: от первых шагов в программировании до архитектуры сложных систем.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link className={buttonVariants({ className: 'h-12 px-5' })} to="/catalog">
                Перейти в каталог <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <a
                className={buttonVariants({ variant: 'outline', className: 'h-12 px-5' })}
                href="#how-it-works"
              >
                Как это работает
              </a>
            </div>
          </div>

          <div className="pixel-panel relative mx-auto w-full max-w-md overflow-hidden p-5 sm:p-7" aria-label="Возможности библиотеки">
            <div className="flex items-center justify-between border-b-2 border-border pb-4 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>ITLib / Online</span>
              <span>Книги · Знания</span>
            </div>
            <div className="relative mt-6 grid min-h-56 place-items-center overflow-hidden border-2 border-border bg-muted sm:min-h-64">
              <div aria-hidden="true" className="absolute inset-0 opacity-50 [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:28px_28px]" />
              <div className="relative grid size-32 place-items-center border-2 border-border bg-card shadow-[8px_8px_0_var(--itlib-shadow-color)] sm:size-40">
                <BookOpenText aria-hidden="true" className="size-16 text-(--itlib-icon-color) sm:size-20" strokeWidth={1.5} />
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs font-medium uppercase tracking-wide text-foreground sm:text-sm">
              <span className="border border-border bg-muted px-2 py-3">Найти</span>
              <span className="border border-border bg-muted px-2 py-3">Открыть</span>
              <span className="border border-border bg-muted px-2 py-3">Читать</span>
            </div>
          </div>
        </section>

        <section aria-labelledby="how-it-works-title" className="relative z-10 mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-20" id="how-it-works">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">01 / Как это работает</p>
          <h2 className="pixel-heading mt-4 max-w-2xl text-balance text-3xl font-medium leading-tight sm:text-4xl" id="how-it-works-title">
            От поиска до чтения — три шага
          </h2>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {steps.map(({ number, icon: Icon, title, description }) => (
              <article className="pixel-panel flex min-h-64 flex-col p-6 sm:p-7" key={number}>
                <div className="flex items-start justify-between">
                  <span className="text-sm font-semibold text-muted-foreground">/{number}</span>
                  <Icon aria-hidden="true" className="size-7 text-(--itlib-icon-color)" strokeWidth={1.6} />
                </div>
                <div className="mt-auto pt-10">
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="about-access-title" className="relative z-10 mx-auto w-full max-w-6xl px-6 py-16 sm:px-10 sm:py-20">
          <div className="pixel-panel grid gap-8 p-6 sm:p-9 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">02 / Доступ</p>
              <h2 className="pixel-heading mt-4 text-balance text-3xl font-medium leading-tight sm:text-4xl" id="about-access-title">
                Читайте на своих условиях
              </h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">
                У каждой книги в каталоге указан тип доступа. Для чтения нужен аккаунт.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="border-l-2 border-border pl-5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Свободный доступ</p>
                <h3 className="mt-3 text-lg font-semibold">Бесплатные книги</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">Открываются сразу после входа в аккаунт.</p>
              </div>
              <div className="border-l-2 border-border pl-5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">По подписке</p>
                <h3 className="mt-3 text-lg font-semibold">Книги по подписке</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">Открываются при активной подписке.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-24 pt-12 text-center sm:px-10 sm:pb-32" aria-labelledby="about-cta-title">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Следующая глава</p>
          <h2 className="pixel-heading mx-auto mt-4 max-w-2xl text-balance text-3xl font-medium leading-tight sm:text-4xl" id="about-cta-title">
            Найдите книгу под вашу задачу
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-muted-foreground">
            Загляните в каталог: возможно, нужная тема уже ждёт вас там.
          </p>
          <Link className={buttonVariants({ className: 'mt-7 h-12 px-6' })} to="/catalog">
            Смотреть книги <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </section>
      </main>
      <HalftoneWordmarkFooter
        height="clamp(420px, 46vw, 560px)"
        meta={`© ${new Date().getFullYear()} · Библиотека знаний в мире IT`}
      />
    </>
  )
}
