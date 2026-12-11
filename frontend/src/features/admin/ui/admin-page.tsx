import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FilePlus2, X } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button } from '@/components/ui/button'
import { bookQueryKeys } from '@/features/catalog/model/book'
import { uploadBook, type BookUpload } from '../api/book-api'
import { BookForm } from './book-form'
import { BookList } from './book-list'

type View = 'books' | 'create'

export function AdminPage() {
  const [view, setView] = useState<View>('books')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [catalogVersion, setCatalogVersion] = useState(0)
  const queryClient = useQueryClient()

  async function handleCreate(book: BookUpload) {
    setSaving(true)
    try {
      await uploadBook(book)
      await queryClient.invalidateQueries({ queryKey: bookQueryKeys.all })
      setCatalogVersion((value) => value + 1)
      setView('books')
      setNotice(`Книга «${book.title}» загружена на сервер.`)
    } finally {
      setSaving(false)
    }
  }

  function changeView(nextView: View) {
    setNotice('')
    setView(nextView)
  }

  return (
    <PageLayout mainClassName="max-w-7xl">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Панель управления</p>
          <h1 className="pixel-heading text-3xl font-semibold sm:text-4xl">Управление библиотекой</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">Загружайте книги и просматривайте каталог библиотеки.</p>
        </div>
        {view === 'books' && <Button className="h-11 gap-2 px-5 text-base" onClick={() => changeView('create')}><FilePlus2 aria-hidden="true" className="size-5" />Добавить книгу</Button>}
      </div>
      {notice && <div className="mt-5 flex items-start justify-between gap-3 border-2 border-border bg-card px-4 py-3 text-sm" role="status"><span>{notice}</span><button aria-label="Скрыть сообщение" className="text-muted-foreground hover:text-foreground" onClick={() => setNotice('')} type="button"><X aria-hidden="true" className="size-4" /></button></div>}
      <nav aria-label="Разделы админки" className="mt-9 flex gap-2 border-b-2 border-border">
        {([{ value: 'books', label: 'Все книги' }, { value: 'create', label: 'Добавить книгу' }] as const).map(({ label, value }) => (
          <button aria-current={view === value ? 'page' : undefined} className={`px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${view === value ? 'border-b-4 border-primary text-foreground' : 'text-muted-foreground hover:text-foreground'}`} disabled={saving} key={value} onClick={() => changeView(value)} type="button">{label}</button>
        ))}
      </nav>
      <div hidden={view !== 'books'}><BookList enabled={view === 'books'} key={catalogVersion} onNotice={setNotice} /></div>
      {view === 'create' && <BookForm onCancel={() => changeView('books')} onCreate={handleCreate} saving={saving} />}
    </PageLayout>
  )
}
