import { authenticatedFetch } from '@/features/auth/api/auth-api'

export async function loadBookFile(id: string, signal: AbortSignal, isAdmin: boolean): Promise<{ blob: Blob; title: string }> {
  let response: Response
  try {
    const path = isAdmin ? `/admin/books/${encodeURIComponent(id)}/download` : `/books/${encodeURIComponent(id)}/file`
    response = await authenticatedFetch(path, { signal })
  } catch (error) {
    if (error instanceof TypeError) throw new Error('Не удалось связаться с сервером. Проверьте соединение.', { cause: error })
    throw error
  }
  if (response.status === 403) throw new Error('Для чтения этой книги нужна активная подписка.')
  if (response.status === 404) throw new Error('Книга не найдена в библиотеке.')
  if (!response.ok) throw new Error('Не удалось открыть книгу. Попробуйте ещё раз.')

  const blob = await response.blob()
  if (await blob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('Эта книга не в формате PDF. Читалка поддерживает PDF-файлы.')
  }

  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = disposition.match(/filename\*=utf-8''([^;]+)/i)?.[1]
  let title = 'Книга'
  if (filename) {
    try { title = decodeURIComponent(filename) } catch { /* use fallback */ }
  } else {
    title = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? title
  }
  return { blob: new Blob([blob], { type: 'application/pdf' }), title: title.replace(/\.pdf$/i, '') }
}
