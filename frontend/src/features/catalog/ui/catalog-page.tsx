import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpenText, Search } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { currentUserQueryKey, getCurrentUser } from '@/features/auth/api/auth-api'
import { listCatalogBooks, searchBooks } from '../api/catalog-api'
import { bookAccessLabels, bookPageSize, bookQueryKeys, type CatalogBook } from '../model/book'
import { catalogSearchParams, type SearchScope } from '../model/catalog-search'
import { maxSearchLength, maxSearchOffset, type SearchHit } from '../model/content-search'

export function CatalogPage({ page, search, scope }: { page: number; search: string; scope: SearchScope }) {
  const navigate = useNavigate()
  const offset = (page - 1) * bookPageSize
  const invalidQuery = Array.from(search).length > maxSearchLength || search.includes('\0')
  const catalogEnabled = scope === 'catalog' && !invalidQuery
  // Only an empty first page establishes that the catalog has no matches.
  const catalogQuery = useCatalogBooks(search ? 0 : offset, search, catalogEnabled)
  const noCatalogMatches = catalogQuery.isSuccess && catalogQuery.data.books.length === 0
  const searchingContents = !invalidQuery && Boolean(search) && (scope === 'content' || noCatalogMatches)
  const needsCatalogPage = catalogEnabled && Boolean(search) && offset > 0 && catalogQuery.isSuccess && !noCatalogMatches
  const catalogPageQuery = useCatalogBooks(offset, search, needsCatalogPage)

  const resetContentPage = searchingContents && offset > maxSearchOffset
  const contentOffset = resetContentPage ? 0 : offset
  const userQuery = useQuery({ queryKey: currentUserQueryKey, queryFn: getCurrentUser, retry: false, enabled: searchingContents })
  const contentQuery = useQuery({
    queryKey: bookQueryKeys.search(contentOffset, search, userQuery.data?.id),
    queryFn: ({ signal }) => searchBooks(contentOffset, search, signal),
    enabled: searchingContents && userQuery.isSuccess,
    retry: false,
  })
  const visiblePage = resetContentPage ? 1 : page
  useEffect(() => {
    if (resetContentPage) {
      void navigate({ to: '/catalog', search: catalogSearchParams(search, scope), replace: true })
    }
  }, [navigate, resetContentPage, scope, search])

  const booksQuery = searchingContents ? contentQuery : needsCatalogPage ? catalogPageQuery : catalogQuery
  const queryToRetry = searchingContents && userQuery.isError ? userQuery : booksQuery
  const error = queryToRetry.error
  const fetching = booksQuery.isFetching || (searchingContents && userQuery.isFetching)
  const data = booksQuery.data
  const empty = data && ('results' in data ? data.results.length === 0 : data.books.length === 0)
  const hasMore = data?.has_more && (!searchingContents || contentOffset + bookPageSize <= maxSearchOffset)

  function changePage(nextPage: number) {
    void navigate({ to: '/catalog', search: { ...catalogSearchParams(search, scope), page: nextPage > 1 ? nextPage : undefined } })
  }

  return (
    <PageLayout>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Библиотека</p>
      <h1 className="pixel-heading mt-3 text-3xl font-semibold sm:text-4xl">Каталог книг</h1>
      <p className="mt-4 max-w-xl leading-7 text-muted-foreground">Для чтения книг по подписке нужен активный доступ.</p>
      <CatalogSearchForm key={`${scope}:${search}`} search={search} />

      {searchingContents && scope === 'catalog' && <p className="mt-4 text-sm text-muted-foreground">По названию и автору совпадений нет. Поиск по содержимому включён автоматически.</p>}
      {searchingContents && <p className="mt-4 text-sm text-muted-foreground">{userQuery.data ? 'Показаны совпадения в книгах, доступных вашему аккаунту.' : 'Без входа поиск доступен по бесплатным книгам.'}</p>}
      {data && 'results' in data && data.degraded && <p className="mt-4 text-sm text-muted-foreground" role="status">Семантический поиск временно недоступен. Показаны совпадения по тексту.</p>}

      {invalidQuery ? (
        <p className="mt-9 text-destructive" role="alert">Введите запрос длиной до 512 символов без нулевых символов.</p>
      ) : error ? (
        <div className="pixel-panel mt-9 p-6" role="alert">
          <h2 className="text-lg font-semibold">{search ? 'Не удалось выполнить поиск' : 'Не удалось загрузить каталог'}</h2>
          <p className="mt-3 text-sm text-muted-foreground">{error.message}</p>
          <Button className="mt-4" disabled={fetching} onClick={() => void queryToRetry.refetch()}>{fetching ? 'Загружаем…' : 'Повторить'}</Button>
        </div>
      ) : booksQuery.isPending ? (
        <p className="mt-12" role="status">{searchingContents ? 'Ищем по содержимому…' : search ? 'Ищем по названию и автору…' : 'Загружаем книги…'}</p>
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
        <Button disabled={visiblePage === 1 || fetching} onClick={() => changePage(visiblePage - 1)} type="button" variant="outline">Назад</Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">Страница {visiblePage}</p>
        <Button disabled={!hasMore || fetching} onClick={() => changePage(visiblePage + 1)} type="button" variant="outline">Далее</Button>
      </nav>
    </PageLayout>
  )
}

function useCatalogBooks(offset: number, search: string, enabled: boolean) {
  return useQuery({
    queryKey: bookQueryKeys.catalog(offset, search),
    queryFn: ({ signal }) => listCatalogBooks(offset, search, signal),
    enabled,
    retry: false,
  })
}

function CatalogSearchForm({ search }: { search: string }) {
  const navigate = useNavigate()
  const [value, setValue] = useState(search)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void navigate({ to: '/catalog', search: catalogSearchParams(value.trim(), 'catalog') })
  }

  return (
    <form className="mt-8 flex max-w-xl gap-2" onSubmit={submit} role="search">
      <Input aria-label="Поиск книг" className="h-11 border-2 border-border bg-card" maxLength={maxSearchLength} onChange={(event) => setValue(event.target.value)} placeholder="Название, автор или фраза из книги" value={value} />
      <Button className="h-11" type="submit"><Search aria-hidden="true" className="size-4" />Найти</Button>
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
