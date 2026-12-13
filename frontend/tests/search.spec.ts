import { expect, test } from '@playwright/test'
import { installApi } from './api-fixture'

const pdfPhrase = 'Фраза из главы'

function searchLink(query: string, page?: number): string {
  const params = new URLSearchParams({ q: query })
  if (page) params.set('page', String(page))
  return `/catalog?${params}`
}

test('a shared search link falls back to PDF results anonymously', async ({ page }) => {
  const api = await installApi(page)
  api.books[0].description = 'Уникальная фраза & примеры'
  await page.goto(searchLink('  Уникальная фраза & примеры  '))
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  await expect(page.getByText('Фрагмент содержимого: Уникальная фраза & примеры', { exact: true })).toBeVisible()
  await expect(page.getByText('Без входа поиск доступен по бесплатным книгам.')).toBeVisible()
  expect(api.searchRequests).toHaveLength(1)
  const request = api.searchRequests[0]
  expect(new URLSearchParams(request.params).get('q')).toBe('Уникальная фраза & примеры')
  expect(new URLSearchParams(request.params).get('offset')).toBe('0')
  expect(new URLSearchParams(request.params).get('limit')).toBe('20')
  expect(request.authorization).toBeUndefined()
  expect(new URLSearchParams(api.catalogRequests[0]).get('search')).toBe('Уникальная фраза & примеры')
})

test('authenticated search opens the matching PDF page', async ({ page }) => {
  const api = await installApi(page, { authenticated: true })
  api.books[0].description = pdfPhrase
  await page.goto(searchLink(pdfPhrase))
  const match = page.getByRole('link', { name: 'Открыть страницу 7 книги «Python 01»', exact: true })
  await expect(match).toHaveAttribute('href', '/reader/book-1?page=7')
  expect(api.searchRequests[0].authorization).toBe('Bearer test-token')
  await match.click()
  await expect(page.locator('#pdf-viewer')).toHaveAttribute('src', /^blob:.*#page=7&toolbar=1&navpanes=0$/)
})

test('anonymous reader keeps the matching page through login', async ({ page }) => {
  const api = await installApi(page)
  api.books[0].description = pdfPhrase
  await page.goto(searchLink(pdfPhrase))
  await page.getByRole('link', { name: 'Открыть страницу 7 книги «Python 01»', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Вход в аккаунт' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/reader/book-1?page=7')
  await page.getByLabel('Email или логин', { exact: true }).fill('reader')
  await page.getByLabel('Пароль', { exact: true }).fill('Test-password-42')
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await expect(page.locator('#pdf-viewer')).toHaveAttribute('src', /^blob:.*#page=7&toolbar=1&navpanes=0$/)
})

test('full-text fallback displays results and treats snippets as plain text', async ({ page }) => {
  const api = await installApi(page)
  api.searchDegraded = true
  api.books[0].description = '<img src=x onerror=alert(1)> пример'
  await page.goto(searchLink('пример'))
  await expect(page.getByRole('status')).toContainText('Показаны совпадения по тексту.')
  await expect(page.getByText('Фрагмент содержимого: <img src=x onerror=alert(1)> пример', { exact: true })).toBeVisible()
  await expect(page.locator('article img')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('search retries after a server error', async ({ page }) => {
  const api = await installApi(page)
  api.searchError = true
  api.books[0].description = pdfPhrase
  await page.goto(searchLink(pdfPhrase))
  await expect(page.getByRole('alert')).toContainText('Поиск временно недоступен.')
  api.searchError = false
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
})

test('search pagination stays within the backend offset limit', async ({ page }) => {
  const api = await installApi(page)
  api.searchHasMore = true
  api.books[0].description = pdfPhrase
  await page.goto(searchLink(pdfPhrase, 6))
  await expect(page.getByRole('heading', { name: 'Книги не найдены', exact: true })).toBeVisible()
  expect(new URLSearchParams(api.searchRequests[0].params).get('offset')).toBe('100')
  await expect(page.getByRole('button', { name: 'Далее', exact: true })).toBeDisabled()
  await page.goto(searchLink(pdfPhrase, 7))
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  await expect(page).toHaveURL((url) => !url.searchParams.has('page'))
  expect(new URLSearchParams(api.searchRequests.at(-1)?.params).get('offset')).toBe('0')
})

test('oversized shared query shows validation without calling search', async ({ page }) => {
  const api = await installApi(page)
  await page.goto(`/catalog?q=${'a'.repeat(513)}`)
  await expect(page.getByRole('alert')).toContainText('до 512 символов')
  expect(api.searchRequests).toHaveLength(0)
})

test('expired search token is refreshed before retrying', async ({ page }) => {
  const api = await installApi(page, { authenticated: true })
  api.books[0].description = pdfPhrase
  let attempts = 0
  await page.route('**/api/v1/search?**', async (route) => {
    attempts += 1
    if (attempts === 1) await route.fulfill({ status: 401, json: { code: 'invalid_token' } })
    else await route.fallback()
  })
  await page.goto(searchLink(pdfPhrase))
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(attempts).toBe(2)
  expect(api.searchRequests[0].authorization).toBe('Bearer test-token')
})

test('logout does not reuse authenticated search results', async ({ page }) => {
  const api = await installApi(page, { authenticated: true })
  const phrase = 'Уникальный фрагмент книги'
  api.books[0].description = phrase
  await page.goto(searchLink(phrase))
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Профиль', exact: true }).click()
  await page.getByRole('button', { name: 'Выйти из аккаунта', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/login')
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Каталог', exact: true }).click()
  await page.getByRole('textbox', { name: 'Поиск книг' }).fill(phrase)
  await page.getByRole('button', { name: 'Найти', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(api.searchRequests).toHaveLength(2)
  expect(api.searchRequests[1].authorization).toBeUndefined()
})
