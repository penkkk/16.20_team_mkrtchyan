import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenText, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { bookPageSize, bookQueryKeys, type CatalogBook } from '@/features/catalog/model/book'
import { deleteBook, downloadBook, listBooks } from '../api/book-api'
import { BookRow } from './book-row'

export function BookList({ enabled, onNotice }: { enabled: boolean; onNotice: (notice: string) => void }) {
  const [offset, setOffset] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [topicInput, setTopicInput] = useState('')
  const [filters, setFilters] = useState({ search: '', topic: '' })
  const [actionError, setActionError] = useState('')
  const [busyBook, setBusyBook] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const booksQuery = useQuery({
    queryKey: bookQueryKeys.admin(offset, filters.search, filters.topic),
    queryFn: ({ signal }) => listBooks(offset, filters.search, filters.topic, signal),
    enabled,
    retry: false,
  })

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setOffset(0)
    setFilters({ search: searchInput.trim(), topic: topicInput.trim() })
    setActionError('')
  }

  async function handleDownload(book: CatalogBook) {
    setActionError('')
    setBusyBook(book.id)
    try {
      await downloadBook(book.id)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось скачать книгу.')
    } finally {
      setBusyBook(null)
    }
  }

  async function handleDelete(book: CatalogBook) {
    if (!window.confirm(`Удалить книгу «${book.title}», её файл и обложку? Это действие нельзя отменить.`)) return
    setActionError('')
    setBusyBook(book.id)
    try {
      await deleteBook(book.id)
      if (offset > 0 && booksQuery.data?.books.length === 1) setOffset((value) => Math.max(0, value - bookPageSize))
      await queryClient.invalidateQueries({ queryKey: bookQueryKeys.all })
      onNotice(`Книга «${book.title}» удалена.`)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Не удалось удалить книгу.')
    } finally {
      setBusyBook(null)
    }
  }

  return (
    <section aria-label="Список книг" className="pixel-panel mt-6 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h2 className="text-xl font-semibold">Все книги</h2><p className="mt-1 text-sm text-muted-foreground">Страница {Math.floor(offset / bookPageSize) + 1}</p></div>
        <Button disabled={booksQuery.isFetching} onClick={() => void booksQuery.refetch()} type="button" variant="outline"><RefreshCw aria-hidden="true" className="size-4" />Обновить</Button>
      </div>
      <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={applyFilters} role="search">
        <label className="grid min-w-0 gap-2 text-sm font-semibold">Поиск по названию, автору или теме<Input className="h-11 border-2 border-border bg-background sm:w-70" onChange={(event) => setSearchInput(event.target.value)} value={searchInput} /></label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">Тема<Input className="h-11 border-2 border-border bg-background sm:w-52" onChange={(event) => setTopicInput(event.target.value)} placeholder="Точное название" value={topicInput} /></label>
        <Button className="h-11" type="submit"><Search aria-hidden="true" className="size-4" />Найти</Button>
      </form>
      {actionError && <p className="mt-5 border-2 border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{actionError}</p>}
      {booksQuery.isPending ? (
        <p className="py-16 text-center text-muted-foreground" role="status">Загружаем книги…</p>
      ) : booksQuery.isError ? (
        <div className="py-16 text-center" role="alert"><p>{booksQuery.error.message}</p><Button className="mt-4" disabled={booksQuery.isFetching} onClick={() => void booksQuery.refetch()}>Повторить</Button></div>
      ) : booksQuery.data.books.length === 0 ? (
        <div className="py-16 text-center"><BookOpenText aria-hidden="true" className="mx-auto size-10 text-muted-foreground" /><h3 className="mt-4 text-lg font-semibold">Книги не найдены</h3><p className="mt-2 text-sm text-muted-foreground">Измените параметры поиска или добавьте книгу.</p></div>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-150 border-collapse text-left text-sm">
            <caption className="sr-only">Книги библиотеки и действия администратора</caption>
            <thead><tr className="border-y-2 border-border bg-muted text-muted-foreground">{['Книга', 'Тема / уровень', 'Доступ', 'Действия'].map((label) => <th className={`px-4 py-3 font-semibold ${label === 'Действия' ? 'text-right' : ''}`} key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{booksQuery.data.books.map((book) => <BookRow book={book} disabled={busyBook !== null} key={book.id} onDelete={() => void handleDelete(book)} onDownload={() => void handleDownload(book)} />)}</tbody>
          </table>
        </div>
      )}
      <nav aria-label="Страницы каталога администратора" className="mt-6 flex items-center justify-between gap-3">
        <Button disabled={offset === 0 || booksQuery.isFetching} onClick={() => setOffset((value) => Math.max(0, value - bookPageSize))} type="button" variant="outline">Назад</Button>
        <Button disabled={!booksQuery.data?.has_more || booksQuery.isFetching} onClick={() => setOffset((value) => value + bookPageSize)} type="button" variant="outline">Далее</Button>
      </nav>
    </section>
  )
}
