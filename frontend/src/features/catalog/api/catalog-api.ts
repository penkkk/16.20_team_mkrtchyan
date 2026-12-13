import { bookPageSize, type CatalogPage } from '../model/book'
import { optionalAuthenticatedFetch } from '@/features/auth/api/auth-api'
import type { ContentSearchResult } from '../model/content-search'

export async function listCatalogBooks(offset: number, search: string, signal?: AbortSignal): Promise<CatalogPage> {
  const params = new URLSearchParams({ limit: String(bookPageSize), offset: String(offset) })
  if (search) {
    params.set('search', search)
    params.set('title_author_only', 'true')
  }
  const response = await fetch(`/api/v1/books?${params}`, { signal })
  if (!response.ok) throw new Error('Не удалось загрузить каталог. Попробуйте ещё раз.')
  return response.json() as Promise<CatalogPage>
}

export async function searchBooks(offset: number, query: string, signal?: AbortSignal): Promise<ContentSearchResult> {
  const params = new URLSearchParams({ q: query, limit: String(bookPageSize), offset: String(offset) })
  const response = await optionalAuthenticatedFetch(`/search?${params}`, { signal })
  if (response.status === 400) throw new Error('Проверьте запрос: от 1 до 512 символов, не более 6 страниц результатов.')
  if (!response.ok) throw new Error('Поиск временно недоступен. Попробуйте ещё раз.')
  return response.json() as Promise<ContentSearchResult>
}
