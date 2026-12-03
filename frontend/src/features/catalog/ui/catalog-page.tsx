import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpenText, Search } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { listCatalogBooks } from '../api/catalog-api'

const accessLabels = { free: 'Бесплатно', subscription: 'По подписке' }

export function CatalogPage() {
  const initialSearch = new URLSearchParams(window.location.search).get('q') ?? ''
  const [searchInput, setSearchInput] = useState(initialSearch)
  const [search, setSearch] = useState(initialSearch)
  const [offset, setOffset] = useState(0)
  const booksQuery = useQuery({
    queryKey: ['catalog', offset, search],
    queryFn: () => listCatalogBooks(offset, search),
    retry: false,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = searchInput.trim()
    setOffset(0)
    setSearch(value)
    const url = new URL(window.location.href)
    if (value) url.searchParams.set('q', value)
    else url.searchParams.delete('q')
    window.history.replaceState(window.history.state, '', url)
  }

  return (
    <main className="relative isolate min-h-svh bg-background px-5 pb-20 text-foreground sm:px-8">
      <div aria-hidden="true" className="home-background pointer-events-none absolute inset-0 -z-10" />
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b-2 border-border py-5"><Link className="flex items-center gap-2 font-semibold" to="/"><BookOpenText aria-hidden="true" className="size-5" /> ITLib</Link><ThemeToggle /></header>
      <div className="mx-auto max-w-6xl pt-10 sm:pt-14">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Библиотека</p>
        <h1 className="pixel-heading mt-3 text-3xl font-semibold sm:text-4xl">Каталог книг</h1>
        <p className="mt-4 max-w-xl leading-7 text-muted-foreground">Выберите книгу и откройте её в читалке. Для книг по подписке нужен активный доступ.</p>
        <form className="mt-8 flex max-w-xl gap-2" onSubmit={submit}><Input aria-label="Поиск по названию, автору или теме" className="h-11 border-2 border-border bg-card" onChange={(event) => setSearchInput(event.target.value)} placeholder="Название, автор или тема" value={searchInput} /><Button className="h-11" type="submit"><Search aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">Найти</span></Button></form>
        {booksQuery.isPending ? <p className="mt-12" role="status">Загружаем книги...</p> : booksQuery.isError ? <div className="mt-10" role="alert"><p>{booksQuery.error instanceof Error ? booksQuery.error.message : 'Не удалось загрузить каталог.'}</p><Button className="mt-4" onClick={() => void booksQuery.refetch()}>Повторить</Button></div> : booksQuery.data.books.length === 0 ? <div className="pixel-panel mt-9 p-8 text-center"><BookOpenText aria-hidden="true" className="mx-auto size-9 text-muted-foreground" /><p className="mt-4 font-semibold">Книги не найдены</p><p className="mt-2 text-sm text-muted-foreground">Попробуйте другой запрос.</p></div> : <div className="mt-9 grid gap-5 md:grid-cols-2">{booksQuery.data.books.map((book) => <article className="pixel-panel flex min-h-62 flex-col p-5 sm:p-6" key={book.id}><div className="flex flex-wrap gap-2 text-xs font-medium"><span className="border border-border bg-muted px-2 py-1">{book.topic}</span><span className="border border-border bg-muted px-2 py-1">{accessLabels[book.access_level]}</span></div><h2 className="mt-5 text-xl font-semibold">{book.title}</h2><p className="mt-1 text-sm text-muted-foreground">{book.author}</p><p className="mt-4 line-clamp-3 flex-1 text-sm leading-6 text-muted-foreground">{book.description}</p><Link className={buttonVariants({ className: 'mt-5 w-fit' })} params={{ bookId: book.id }} to="/reader/$bookId">Читать <ArrowRight aria-hidden="true" className="size-4" /></Link></article>)}</div>}
        <div className="mt-8 flex justify-between gap-3"><Button disabled={offset === 0 || booksQuery.isFetching} onClick={() => setOffset((value) => Math.max(0, value - 20))} type="button" variant="outline">Назад</Button><Button disabled={!booksQuery.data?.has_more || booksQuery.isFetching} onClick={() => setOffset((value) => value + 20)} type="button" variant="outline">Далее</Button></div>
      </div>
    </main>
  )
}
