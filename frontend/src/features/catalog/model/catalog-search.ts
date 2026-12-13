import { bookPageSize } from './book'
import { maxSearchOffset } from './content-search'

export type SearchScope = 'catalog' | 'content'
export type CatalogSearch = { search?: string; q?: string; page?: number }

export function catalogSearchParams(query: string, scope: SearchScope): CatalogSearch {
  if (!query) return {}
  return scope === 'catalog' ? { search: query } : { q: query }
}

export function parseCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  const catalogQuery = typeof search.search === 'string' ? search.search.trim() : ''
  const contentQuery = typeof search.q === 'string' ? search.q.trim() : ''
  const scope = catalogQuery ? 'catalog' : 'content'
  const page = typeof search.page === 'string' || typeof search.page === 'number'
    ? Number(search.page)
    : 1
  const offset = (page - 1) * bookPageSize
  const searchingContent = scope === 'content' && Boolean(contentQuery)
  const validPage = Number.isSafeInteger(page) && page > 1 && Number.isSafeInteger(offset) && (!searchingContent || offset <= maxSearchOffset)
  return {
    search: catalogQuery || undefined,
    q: catalogQuery ? undefined : contentQuery || undefined,
    page: validPage ? page : undefined,
  }
}
