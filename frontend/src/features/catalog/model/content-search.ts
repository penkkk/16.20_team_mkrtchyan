import type { CatalogBook } from './book'

export const maxSearchOffset = 100
export const maxSearchLength = 512

export type SearchMatch = {
  snippet: string
  reader_url: string
  file_url: string
  page_number: number
  chunk_index: number
  score: number
}

export type SearchHit = Pick<CatalogBook, 'title' | 'author' | 'topic' | 'access_level'> & {
  book_id: string
  matches: SearchMatch[]
  score: number
}

export type ContentSearchResult = {
  query: string
  mode: 'fulltext' | 'hybrid'
  degraded: boolean
  fallback_reason?: string
  results: SearchHit[]
  limit: number
  offset: number
  has_more: boolean
}
