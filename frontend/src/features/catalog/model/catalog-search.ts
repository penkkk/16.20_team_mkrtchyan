import { bookPageSize } from './book'

export type CatalogSearch = { search?: string; q?: string; page?: number }

export function parseCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  const catalogQuery = typeof search.search === 'string' ? search.search.trim() : ''
  const legacyQuery = typeof search.q === 'string' ? search.q.trim() : ''
  const page = typeof search.page === 'string' || typeof search.page === 'number'
    ? Number(search.page)
    : 1
  const offset = (page - 1) * bookPageSize
  const validPage = Number.isSafeInteger(page) && page > 1 && Number.isSafeInteger(offset)
  return {
    search: catalogQuery || legacyQuery || undefined,
    q: undefined,
    page: validPage ? page : undefined,
  }
}
