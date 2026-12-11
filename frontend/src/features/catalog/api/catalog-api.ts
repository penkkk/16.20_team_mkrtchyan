import { bookPageSize, type CatalogPage } from '../model/book'

export async function listCatalogBooks(offset: number, search: string, signal?: AbortSignal): Promise<CatalogPage> {
  const params = new URLSearchParams({ limit: String(bookPageSize), offset: String(offset), search })
  const response = await fetch(`/api/v1/books?${params}`, { signal })
  if (!response.ok) throw new Error('Не удалось загрузить каталог. Попробуйте ещё раз.')
  return response.json() as Promise<CatalogPage>
}
