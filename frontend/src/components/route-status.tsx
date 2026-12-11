import { useState } from 'react'
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { BookOpenText, RefreshCw } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button, buttonVariants } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <PageLayout mainClassName="grid place-items-center">
      <section className="pixel-panel w-full max-w-lg p-6 text-center sm:p-10">
        <p className="text-sm text-muted-foreground">404</p>
        <BookOpenText aria-hidden="true" className="mx-auto mt-5 size-10" />
        <h1 className="pixel-heading mt-5 text-2xl sm:text-3xl">Страница не найдена</h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">Возможно, ссылка устарела или в адресе есть опечатка. Выберите книгу в каталоге или вернитесь на главную.</p>
        <StatusLinks />
      </section>
    </PageLayout>
  )
}

export function RouteErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)
  const [retryFailed, setRetryFailed] = useState(false)

  async function retry() {
    setRetrying(true)
    setRetryFailed(false)
    try {
      await router.invalidate()
      reset()
    } catch {
      setRetryFailed(true)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <PageLayout mainClassName="grid place-items-center">
      <section className="pixel-panel w-full max-w-lg p-6 text-center sm:p-10" role="alert">
        <h1 className="pixel-heading text-2xl sm:text-3xl">Не удалось открыть страницу</h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">Проверьте соединение и попробуйте ещё раз. Можно также перейти в каталог или на главную.</p>
        <Button className="mt-6 h-11 px-4" disabled={retrying} onClick={() => void retry()} type="button"><RefreshCw aria-hidden="true" className="size-4" />{retrying ? 'Загружаем…' : 'Попробовать снова'}</Button>
        {retryFailed && <p className="mt-4 text-sm">Страница пока недоступна. Попробуйте позже.</p>}
        <StatusLinks />
      </section>
    </PageLayout>
  )
}

function StatusLinks() {
  return (
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <Link className={buttonVariants({ variant: 'outline', className: 'h-10 px-4' })} to="/catalog">В каталог</Link>
      <Link className={buttonVariants({ variant: 'outline', className: 'h-10 px-4' })} to="/">На главную</Link>
    </div>
  )
}
