import { Link } from '@tanstack/react-router'
import { BookOpenText, Download, Trash2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { bookAccessLabels, bookLevelLabels, type CatalogBook } from '@/features/catalog/model/book'

type BookRowProps = {
  book: CatalogBook
  disabled: boolean
  onDownload: () => void
  onDelete: () => void
}

export function BookRow({ book, disabled, onDownload, onDelete }: BookRowProps) {
  return (
    <tr className="border-b border-border/70 align-middle hover:bg-muted/45">
      <td className="px-4 py-4">
        <div className="flex min-w-55 items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center border-2 border-border bg-secondary"><BookOpenText aria-hidden="true" className="size-5" /></span>
          <div><p className="font-semibold text-foreground">{book.title}</p><p className="mt-1 text-muted-foreground">{book.author}</p></div>
        </div>
      </td>
      <td className="px-4 py-4"><p>{book.topic}</p><p className="mt-1 text-muted-foreground">{bookLevelLabels[book.level]}</p></td>
      <td className="px-4 py-4"><span className="inline-block border border-border bg-secondary px-2 py-1 text-xs font-medium">{bookAccessLabels[book.access_level]}</span></td>
      <td className="px-4 py-4 text-right">
        <div className="flex justify-end gap-2">
          <Link aria-label={`Читать книгу «${book.title}»`} className={buttonVariants({ size: 'sm', variant: 'outline' })} params={{ bookId: book.id }} to="/reader/$bookId">Читать</Link>
          <Button aria-label={`Скачать книгу «${book.title}»`} disabled={disabled} onClick={onDownload} size="icon" title="Скачать книгу" type="button" variant="outline"><Download aria-hidden="true" className="size-4" /></Button>
          <Button aria-label={`Удалить книгу «${book.title}»`} disabled={disabled} onClick={onDelete} size="icon" title="Удалить книгу" type="button" variant="destructive"><Trash2 aria-hidden="true" className="size-4" /></Button>
        </div>
      </td>
    </tr>
  )
}
