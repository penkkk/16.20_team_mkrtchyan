import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpenText, Search } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { currentUserQueryKey, getCurrentUser } from '@/features/auth/api/auth-api'
import { listCatalogBooks, searchBooks } from '../api/catalog-api'
import { bookAccessLabels, bookPageSize, bookQueryKeys, type CatalogBook, type CatalogPage as CatalogData } from '../model/book'
import { maxSearchLength, maxSearchOffset, type ContentSearchResult, type SearchHit } from '../model/content-search'

export function CatalogPage({ page, search }: { page: number; search: string }) {
  const navigate = useNavigate()
  const offset = (page - 1) * bookPageSize
  const userQuery = useQuery({ queryKey: currentUserQueryKey, queryFn: getCurrentUser, retry: false, enabled: Boolean(search) })
  const invalidQuery = Array.from(search).length > maxSearchLength || search.includes('\0')
  const booksQuery = useQuery({
    queryKey: search ? bookQueryKeys.search(offset, search, userQuery.data?.id) : bookQueryKeys.catalog(offset, ''),
    queryFn: async ({ signal }): Promise<CatalogData | ContentSearchResult> => search ? searchBooks(offset, search, signal) : listCatalogBooks(offset, signal),
    enabled: !search || (userQuery.isSuccess && !invalidQuery),
    retry: false,
  })
  const error = search && userQuery.error ? userQuery.error : booksQuery.error
  const fetching = booksQuery.isFetching || Boolean(search && userQuery.isFetching)
  const data = booksQuery.data
  const empty = data && ('results' in data ? data.results.length === 0 : data.books.length === 0)
  const hasMore = data?.has_more && (!search || offset + bookPageSize <= maxSearchOffset)

  function retry() {
    if (search && userQuery.isError) void userQuery.refetch()
    else void booksQuery.refetch()
  }

  function changePage(nextPage: number) {
    void navigate({ to: '/catalog', search: { q: search || undefined, page: nextPage > 1 ? nextPage : undefined } })
  }

  return (
    <PageLayout>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Библиотека</p>
      <h1 className="pixel-heading mt-3 text-3xl font-semibold sm:text-4xl">Каталог книг</h1>
      <p className="mt-4 max-w-xl leading-7 text-muted-foreground">Ищите по содержимому книг и открывайте нужную страницу в читалке. Для книг по подписке нужен активный доступ.</p>
      <CatalogSearchForm key={search} search={search} />

      {search && <p className="mt-4 text-sm text-muted-foreground">{userQuery.data ? 'Показаны совпадения в книгах, доступных вашему аккаунту.' : 'Без входа поиск доступен по бесплатным книгам.'}</p>}
      {data && 'results' in data && data.degraded && <p className="mt-4 text-sm text-muted-foreground" role="status">Семантический поиск временно недоступен. Показаны совпадения по тексту.</p>}

      {invalidQuery ? (
        <p className="mt-9 text-destructive" role="alert">Введите запрос длиной до 512 символов без нулевых символов.</p>
      ) : error ? (
        <div className="pixel-panel mt-9 p-6" role="alert">
          <h2 className="text-lg font-semibold">{search ? 'Не удалось выполнить поиск' : 'Не удалось загрузить каталог'}</h2>
          <p className="mt-3 text-sm text-muted-foreground">{error.message}</p>
          <Button className="mt-4" disabled={fetching} onClick={retry}>{fetching ? 'Загружаем…' : 'Повторить'}</Button>
        </div>
      ) : booksQuery.isPending ? (
        <p className="mt-12" role="status">{search ? 'Ищем в книгах…' : 'Загружаем книги…'}</p>
      ) : empty ? (
        <div className="pixel-panel mt-9 p-8 text-center">
          <BookOpenText aria-hidden="true" className="mx-auto size-9 text-muted-foreground" />
          <h2 className="mt-4 font-semibold">Книги не найдены</h2>
          <p className="mt-2 text-sm text-muted-foreground">Попробуйте другой запрос или вернитесь на первую страницу.</p>
          {(search || page > 1) && <Link className={buttonVariants({ variant: 'outline', className: 'mt-5' })} search={{}} to="/catalog">Сбросить поиск</Link>}
        </div>
      ) : (
        <div className="mt-9 grid gap-5 md:grid-cols-2">{data && ('results' in data ? data.results.map((hit) => <SearchBookCard hit={hit} key={hit.book_id} />) : data.books.map((book) => <BookCard book={book} key={book.id} />))}</div>
      )}

      <nav aria-label="Страницы каталога" className="mt-8 flex items-center justify-between gap-3">
        <Button disabled={page === 1 || fetching} onClick={() => changePage(page - 1)} type="button" variant="outline">Назад</Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">Страница {page}</p>
        <Button disabled={!hasMore || fetching} onClick={() => changePage(page + 1)} type="button" variant="outline">Далее</Button>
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
      <Input aria-label="Поиск по содержимому книг" className="h-11 border-2 border-border bg-card" maxLength={maxSearchLength} onChange={(event) => setValue(event.target.value)} placeholder="Тема, вопрос или фраза из книги" value={value} />
      <Button className="h-11" type="submit"><Search aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Найти</span></Button>
    </form>
  )
}

function SearchBookCard({ hit }: { hit: SearchHit }) {
  return (
    <article className="pixel-panel min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap gap-2 text-xs font-medium"><span className="border border-border bg-muted px-2 py-1">{hit.topic}</span><span className="border border-border bg-muted px-2 py-1">{bookAccessLabels[hit.access_level]}</span></div>
      <h2 className="mt-5 text-xl font-semibold [overflow-wrap:anywhere]">{hit.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{hit.author}</p>
      <ul className="mt-5 space-y-5">
        {hit.matches.map((match) => (
          <li className="border-t border-border pt-4" key={`${match.page_number}-${match.chunk_index}`}>
            <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">{match.snippet}</p>
            <Link aria-label={`Открыть страницу ${match.page_number} книги «${hit.title}»`} className={buttonVariants({ variant: 'outline', className: 'mt-3' })} params={{ bookId: hit.book_id }} search={{ page: match.page_number }} to="/reader/$bookId">Страница {match.page_number}<ArrowRight aria-hidden="true" className="size-4" /></Link>
          </li>
        ))}
      </ul>
    </article>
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
