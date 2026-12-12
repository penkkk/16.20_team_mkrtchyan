export function parseReaderSearch(search: Record<string, unknown>): { page?: number } {
  const page = typeof search.page === 'string' || typeof search.page === 'number' ? Number(search.page) : 0
  return { page: Number.isSafeInteger(page) && page > 0 ? page : undefined }
}
