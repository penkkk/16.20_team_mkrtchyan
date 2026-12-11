import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, BookOpenText, Download, Maximize, RefreshCw } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { loadBookFile } from '../api/reader-api'

type LoadedBook = { url: string; title: string }

export function ReaderPage({ bookId, isAdmin }: { bookId: string; isAdmin: boolean }) {
  const [book, setBook] = useState<LoadedBook | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let url: string | null = null
    loadBookFile(bookId, controller.signal, isAdmin).then(({ blob, title }) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setBook({ url, title })
      setLoading(false)
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return
      setError(cause instanceof Error ? cause.message : 'Не удалось открыть книгу.')
      setLoading(false)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [bookId, isAdmin, attempt])

  function retry() {
    setBook(null)
    setError('')
    setLoading(true)
    setAttempt((value) => value + 1)
  }

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <SiteHeader />
      <main className="flex flex-1 flex-col">
      <header className="border-b-2 border-border bg-card px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link aria-label="Вернуться в каталог" className="pixel-frame grid size-10 shrink-0 place-items-center" to="/catalog"><ArrowLeft aria-hidden="true" className="size-5" /></Link>
            <div className="min-w-0"><p className="text-xs text-muted-foreground">ITLib · Читалка PDF</p><h1 className="truncate text-base font-semibold sm:text-lg">{book?.title ?? 'Открываем книгу'}</h1></div>
          </div>
          <div className="flex items-center gap-2">
            {book && <>
              <Button aria-label="Открыть на весь экран" onClick={() => document.getElementById('pdf-viewer')?.requestFullscreen()} size="icon" title="На весь экран" type="button" variant="outline"><Maximize aria-hidden="true" className="size-4" /></Button>
              <a className={buttonVariants({ variant: 'outline' })} download={`${book.title}.pdf`} href={book.url}><Download aria-hidden="true" className="size-4" /> Скачать</a>
            </>}
          </div>
        </div>
      </header>
      {loading ? <div className="flex flex-1 items-center justify-center px-6 text-center" role="status">Загружаем PDF...</div> : error ? <div className="mx-auto my-auto max-w-md px-6 py-12 text-center" role="alert"><BookOpenText aria-hidden="true" className="mx-auto size-10 text-muted-foreground" /><h2 className="mt-4 text-xl font-semibold">Не удалось открыть книгу</h2><p className="mt-3 text-muted-foreground">{error}</p><div className="mt-6 flex justify-center gap-3"><Button onClick={retry}><RefreshCw aria-hidden="true" className="size-4" /> Повторить</Button><Link className={buttonVariants({ variant: 'outline' })} to="/catalog">В каталог</Link></div></div> : book ? <iframe aria-label={`PDF: ${book.title}`} className="min-h-[70svh] w-full flex-1 border-0 bg-white" id="pdf-viewer" src={`${book.url}#toolbar=1&navpanes=0`} title={book.title} /> : null}
      </main>
    </div>
  )
}
