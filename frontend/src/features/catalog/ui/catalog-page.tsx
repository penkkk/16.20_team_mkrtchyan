import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpenText, Search } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { listCatalogBooks } from '../api/catalog-api'
import { bookAccessLabels, bookPageSize, bookQueryKeys, type CatalogBook } from '../model/book'

export function CatalogPage({ page, search }: { page: number; search: string }) {
  const navigate = useNavigate()
  const offset = (page - 1) * bookPageSize
  const booksQuery = useQuery({
    queryKey: bookQueryKeys.catalog(offset, search),
    queryFn: ({ signal }) => listCatalogBooks(offset, search, signal),
    retry: false,
  })

  function changePage(nextPage: number) {
    void navigate({ to: '/catalog', search: { q: search || undefined, page: nextPage > 1 ? nextPage : undefined } })
  }

  return (
    <PageLayout>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Библиотека</p>
      <h1 className="pixel-heading mt-3 text-3xl font-semibold sm:text-4xl">Каталог книг</h1>
      <p className="mt-4 max-w-xl leading-7 text-muted-foreground">Выберите книгу и откройте её в читалке. Для книг по подписке нужен активный доступ.</p>
      <CatalogSearchForm key={search} search={search} />

      {booksQuery.isPending ? (
        <p className="mt-12" role="status">Загружаем книги…</p>
      ) : booksQuery.isError ? (
        <div className="pixel-panel mt-9 p-6" role="alert">
          <h2 className="text-lg font-semibold">Не удалось загрузить каталог</h2>
          <p className="mt-3 text-sm text-muted-foreground">{booksQuery.error.message}</p>
          <Button className="mt-4" disabled={booksQuery.isFetching} onClick={() => void booksQuery.refetch()}>{booksQuery.isFetching ? 'Загружаем…' : 'Повторить'}</Button>
        </div>
      ) : booksQuery.data.books.length === 0 ? (
        <div className="pixel-panel mt-9 p-8 text-center">
          <BookOpenText aria-hidden="true" className="mx-auto size-9 text-muted-foreground" />
          <h2 className="mt-4 font-semibold">Книги не найдены</h2>
          <p className="mt-2 text-sm text-muted-foreground">Попробуйте другой запрос или вернитесь на первую страницу.</p>
          {(search || page > 1) && <Link className={buttonVariants({ variant: 'outline', className: 'mt-5' })} search={{}} to="/catalog">Сбросить поиск</Link>}
        </div>
      ) : (
        <div className="mt-9 grid gap-5 md:grid-cols-2">{booksQuery.data.books.map((book) => <BookCard book={book} key={book.id} />)}</div>
      )}

      <nav aria-label="Страницы каталога" className="mt-8 flex items-center justify-between gap-3">
        <Button disabled={page === 1 || booksQuery.isFetching} onClick={() => changePage(page - 1)} type="button" variant="outline">Назад</Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">Страница {page}</p>
        <Button disabled={!booksQuery.data?.has_more || booksQuery.isFetching} onClick={() => changePage(page + 1)} type="button" variant="outline">Далее</Button>
      </nav>
    </PageLayout>
  )
}

function CatalogSearchForm({ search }: { search: string }) {
  const navigate = useNavigate()
  const [value, setValue] = useState(search)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void navigate({ to: '/catalog', search: { q: value.trim() || undefined } })
  }

  return (
    <form className="mt-8 flex max-w-xl gap-2" onSubmit={submit} role="search">
      <Input aria-label="Поиск по названию, автору или теме" className="h-11 border-2 border-border bg-card" onChange={(event) => setValue(event.target.value)} placeholder="Название, автор или тема" value={value} />
      <Button className="h-11" type="submit"><Search aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Найти</span></Button>
    </form>
  )
}

function BookCard({ book }: { book: CatalogBook }) {
  return (
    <article className="pixel-panel flex min-h-62 min-w-0 flex-col p-5 sm:p-6">
      <div className="flex flex-wrap gap-2 text-xs font-medium"><span className="border border-border bg-muted px-2 py-1">{book.topic}</span><span className="border border-border bg-muted px-2 py-1">{bookAccessLabels[book.access_level]}</span></div>
      <h2 className="mt-5 text-xl font-semibold [overflow-wrap:anywhere]">{book.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{book.author}</p>
      <p className="mt-4 line-clamp-3 flex-1 text-sm leading-6 text-muted-foreground">{book.description}</p>
      <Link aria-label={`Читать книгу «${book.title}»`} className={buttonVariants({ className: 'mt-5 w-fit' })} params={{ bookId: book.id }} to="/reader/$bookId">Читать<ArrowRight aria-hidden="true" className="size-4" /></Link>
    </article>
  )
}
