export type CatalogBook = {
  id: string
  title: string
  author: string
  description: string
  topic: string
  access_level: 'free' | 'subscription'
  level: 'beginner' | 'intermediate' | 'advanced'
}

export type CatalogPage = {
  books: CatalogBook[]
  limit: number
  offset: number
  has_more: boolean
}

export const bookPageSize = 20
export const bookLevelLabels: Record<CatalogBook['level'], string> = {
  beginner: 'Начальный',
  intermediate: 'Средний',
  advanced: 'Продвинутый',
}
export const bookAccessLabels: Record<CatalogBook['access_level'], string> = {
  free: 'Бесплатно',
  subscription: 'По подписке',
}

export const bookQueryKeys = {
  all: ['books'] as const,
  catalog: (offset: number, search: string) => ['books', 'catalog', offset, search] as const,
  search: (offset: number, query: string, userId: string | undefined) => ['books', 'search', userId, offset, query] as const,
  admin: (offset: number, search: string, topic: string) => ['books', 'admin', offset, search, topic] as const,
}
