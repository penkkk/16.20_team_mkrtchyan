import { useState, type FormEvent, type ReactNode } from 'react'
import { UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { bookAccessLabels, bookLevelLabels, type CatalogBook } from '@/features/catalog/model/book'
import type { BookUpload } from '../api/book-api'

export function BookForm({ onCancel, onCreate, saving }: { onCancel: () => void; onCreate: (book: BookUpload) => Promise<void>; saving: boolean }) {
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [technology, setTechnology] = useState('')
  const [level, setLevel] = useState<CatalogBook['level']>('beginner')
  const [access, setAccess] = useState<CatalogBook['access_level']>('subscription')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [cover, setCover] = useState<File | null>(null)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError('')
    if (!title.trim() || !author.trim() || !technology.trim() || !description.trim() || !file || !cover) {
      setError('Заполните все обязательные поля и выберите файл книги и обложку.')
      return
    }
    if (!file.size || !cover.size) {
      setError('Файл книги и обложка не должны быть пустыми.')
      return
    }
    if (file.size + cover.size >= 100 * 1024 * 1024) {
      setError('Общий размер файлов должен быть меньше 100 МиБ.')
      return
    }
    if (!/\.(pdf|epub)$/i.test(file.name)) {
      setError('Для книги выберите файл PDF или EPUB.')
      return
    }
    if (cover && !/\.(png|jpe?g|webp)$/i.test(cover.name)) {
      setError('Для обложки выберите PNG, JPG или WebP.')
      return
    }
    try {
      await onCreate({ title: title.trim(), author: author.trim(), topic: technology.trim(), level, access_level: access, description: description.trim(), file, cover })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось загрузить книгу. Попробуйте ещё раз.')
    }
  }

  return (
    <section aria-labelledby="book-form-title" className="pixel-panel mt-6 max-w-4xl p-5 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold" id="book-form-title">Новая книга</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Заполните карточку и выберите файл книги и обложку для загрузки на сервер.</p>
        </div>
        <Button aria-label="Закрыть форму" disabled={saving} onClick={onCancel} size="icon" type="button" variant="ghost"><X aria-hidden="true" /></Button>
      </div>
      <form className="mt-8 grid gap-6" onSubmit={(event) => void submit(event)}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Название *">
            <Input autoFocus className="h-11 border-2 border-border bg-background" maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder="Например, Чистый код" required value={title} />
          </Field>
          <Field label="Автор *">
            <Input className="h-11 border-2 border-border bg-background" maxLength={150} onChange={(event) => setAuthor(event.target.value)} placeholder="Имя автора" required value={author} />
          </Field>
          <Field label="Тема / технология *">
            <Input className="h-11 border-2 border-border bg-background" maxLength={100} onChange={(event) => setTechnology(event.target.value)} placeholder="Например, Python" required value={technology} />
          </Field>
          <Field label="Уровень">
            <select className="h-11 w-full border-2 border-border bg-background px-3 text-base" onChange={(event) => setLevel(event.target.value as CatalogBook['level'])} value={level}>
              {Object.entries(bookLevelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Доступ">
            <select className="h-11 w-full border-2 border-border bg-background px-3 text-base" onChange={(event) => setAccess(event.target.value as CatalogBook['access_level'])} value={access}>
              {Object.entries(bookAccessLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Описание *">
          <Textarea className="min-h-30 border-2 border-border bg-background p-3" maxLength={2000} onChange={(event) => setDescription(event.target.value)} placeholder="Кратко расскажите, о чём эта книга" required value={description} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <FileField accept=".pdf,.epub,application/pdf,application/epub+zip" file={file} hint="PDF или EPUB · обязательное поле" label="Файл книги *" onChange={setFile} />
          <FileField accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" file={cover} hint="PNG, JPG или WebP · обязательное поле" label="Обложка *" onChange={setCover} />
        </div>
        {error && <p className="border-2 border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</p>}
        <div className="flex flex-col-reverse gap-3 border-t-2 border-border pt-6 sm:flex-row sm:justify-end">
          <Button className="h-11 px-5" disabled={saving} onClick={onCancel} type="button" variant="outline">Отмена</Button>
          <Button className="h-11 px-5" disabled={saving} type="submit">{saving ? 'Сохраняем…' : 'Загрузить книгу'}</Button>
        </div>
      </form>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{children}</label>
}

type FileFieldProps = {
  label: string
  hint: string
  accept: string
  file: File | null
  onChange: (file: File | null) => void
}

function FileField({ label, hint, accept, file, onChange }: FileFieldProps) {
  return (
    <label className="group grid min-w-0 gap-2 text-sm font-semibold">
      {label}
      <span className="flex min-h-30 cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-border bg-muted/45 px-4 py-4 text-center hover:bg-muted group-focus-within:ring-2 group-focus-within:ring-ring">
        <UploadCloud aria-hidden="true" className="size-6" />
        <span className="max-w-full truncate text-sm font-medium">{file ? file.name : 'Выбрать файл'}</span>
        <span className="text-xs font-normal text-muted-foreground">{hint}</span>
      </span>
      <input accept={accept} className="sr-only" onChange={(event) => onChange(event.target.files?.[0] ?? null)} type="file" />
    </label>
  )
}
