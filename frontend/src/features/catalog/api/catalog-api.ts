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

export async function listCatalogBooks(offset: number, search: string): Promise<CatalogPage> {
  const params = new URLSearchParams({ limit: '20', offset: String(offset), search })
  const response = await fetch(`/api/v1/books?${params}`)
  if (!response.ok) throw new Error('Не удалось загрузить каталог. Попробуйте ещё раз.')
  return response.json() as Promise<CatalogPage>
}
