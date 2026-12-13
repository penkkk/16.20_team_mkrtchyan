import type { Page } from '@playwright/test'
import type { CurrentUser } from '../src/features/auth/api/auth-api'
import type { CatalogBook } from '../src/features/catalog/model/book'

export async function installApi(page: Page, options: { authenticated?: boolean; admin?: boolean; userError?: boolean } = {}) {
  const user: CurrentUser = { id: 'test-user', username: 'reader', email: 'reader@example.com', name: 'Иван', surname: 'Иванов', tg_username: '', role: options.admin ? 'admin' : 'user' }
  const state = {
    authenticated: options.authenticated ?? false,
    userError: options.userError ?? false,
    catalogError: false,
    searchError: false,
    searchDegraded: false,
    searchHasMore: false,
    books: Array.from({ length: 25 }, (_, index): CatalogBook => ({ id: `book-${index + 1}`, title: `Python ${String(index + 1).padStart(2, '0')}`, author: 'Автор', description: 'Описание книги', topic: 'Python', access_level: 'free', level: 'beginner' })),
    catalogRequests: [] as string[],
    searchRequests: [] as { params: string; authorization?: string }[],
    uploads: [] as string[],
    authRequests: 0,
  }

  // Every API request is handled here; the suite never calls the real backend.
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    const method = request.method()
    if (path === '/auth/refresh') {
      await route.fulfill({ status: state.authenticated ? 200 : 401, json: { accessToken: 'test-token' } })
    } else if (path === '/me') {
      await route.fulfill({ status: state.userError ? 503 : state.authenticated ? 200 : 401, json: user })
    } else if (['/auth/login', '/auth/register'].includes(path)) {
      state.authenticated = true
      state.authRequests += 1
      await route.fulfill({ json: { accessToken: 'test-token', user } })
    } else if (path === '/auth/logout') {
      state.authenticated = false
      await route.fulfill({ json: {} })
    } else if (path === '/subscription') {
      await route.fulfill({ json: { active: false, starts_at: null, expires_at: null } })
    } else if (path === '/search') {
      state.searchRequests.push({ params: url.search, authorization: request.headers().authorization })
      const query = url.searchParams.get('q') ?? ''
      const offset = Number(url.searchParams.get('offset')) || 0
      const books = state.books.filter((book) => `${book.title} ${book.author} ${book.topic} ${book.description}`.toLowerCase().includes(query.toLowerCase()))
      const results = books.slice(offset, offset + 20).map((book) => ({
        book_id: book.id, title: book.title, author: book.author, topic: book.topic, access_level: book.access_level, score: 0.1,
        matches: [{ snippet: `Фрагмент содержимого: ${book.description}`, page_number: 7, chunk_index: 0, score: 0.1, reader_url: `/reader/${book.id}?page=7`, file_url: `/api/v1/books/${book.id}/read#page=7` }],
      }))
      await route.fulfill({ status: state.searchError ? 503 : 200, json: { query, mode: state.searchDegraded ? 'fulltext' : 'hybrid', degraded: state.searchDegraded, results, offset, limit: 20, has_more: state.searchHasMore || books.length > offset + 20 } })
    } else if (['/books', '/admin/books'].includes(path)) {
      if (path === '/books') state.catalogRequests.push(url.search)
      const search = (url.searchParams.get('search') ?? '').toLowerCase()
      const topic = url.searchParams.get('topic') ?? ''
      const titleAuthorOnly = url.searchParams.get('title_author_only') === 'true'
      const books = state.books.filter((book) => {
        const fields = titleAuthorOnly ? [book.title, book.author] : [book.title, book.author, book.topic]
        return fields.some((field) => field.toLowerCase().includes(search)) && (!topic || topic === book.topic)
      })
      const offset = Number(url.searchParams.get('offset')) || 0
      await route.fulfill({ status: state.catalogError ? 503 : 200, json: { books: books.slice(offset, offset + 20), offset, limit: 20, has_more: books.length > offset + 20 } })
    } else if (path === '/admin/upload' && method === 'POST') {
      state.uploads.push(request.postDataBuffer()?.toString() ?? '')
      state.books.unshift({ ...state.books[0], id: 'book-added', title: 'Новая книга' })
      await route.fulfill({ status: 201, json: {} })
    } else if (/^\/admin\/books\/[^/]+$/.test(path) && method === 'DELETE') {
      state.books = state.books.filter((book) => book.id !== path.split('/').pop())
      await route.fulfill({ json: {} })
    } else if (/^\/books\/[^/]+\/read$/.test(path) || /^\/admin\/books\/[^/]+\/download$/.test(path)) {
      const disposition = path.startsWith('/admin/') ? 'attachment; filename="Python.pdf"' : 'inline'
      await route.fulfill({ contentType: 'application/pdf', headers: { 'Content-Disposition': disposition }, body: '%PDF-1.4\n%%EOF' })
    } else if (/^\/auth\/(google|yandex)\/start$/.test(path)) {
      await route.fulfill({ contentType: 'text/plain', body: 'OAuth test destination' })
    } else {
      await route.fulfill({ status: 404, json: { message: 'Unexpected test endpoint' } })
    }
  })
  return state
}
