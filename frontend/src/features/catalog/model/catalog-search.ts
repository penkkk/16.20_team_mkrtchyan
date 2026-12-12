import { bookPageSize } from './book'
import { maxSearchOffset } from './content-search'

export type CatalogSearch = { q?: string; page?: number }

export function parseCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  const q = typeof search.q === 'string' ? search.q.trim() : ''
  const page = typeof search.page === 'string' || typeof search.page === 'number'
    ? Number(search.page)
    : 1
  const offset = (page - 1) * bookPageSize
  const validPage = Number.isSafeInteger(page) && page > 1 && Number.isSafeInteger(offset) && (!q || offset <= maxSearchOffset)
  return { q: q || undefined, page: validPage ? page : undefined }
}
