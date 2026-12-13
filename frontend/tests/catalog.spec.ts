import { expect, test } from '@playwright/test'
import { installApi } from './api-fixture'

test('invalid URL parameters fall back to an unfiltered first page', async ({ page }) => {
  const api = await installApi(page)
  await page.goto('/catalog?search=%5B1%5D&q=%7B%22invalid%22%3Atrue%7D&page=-5')
  await expect(page.getByRole('textbox', { name: 'Поиск книг' })).toHaveValue('')
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(new URLSearchParams(api.catalogRequests[0]).get('offset')).toBe('0')
})

test('home searches by title and the catalog can search by author even when content search is unavailable', async ({ page }) => {
  const api = await installApi(page)
  api.books[0].title = 'Эффективный Go'
  api.books[0].author = 'Роб Пайк'
  api.searchError = true
  await page.goto('/')
  await expect(page.getByRole('search').getByRole('combobox')).toHaveCount(0)
  const homeSearch = page.getByRole('textbox', { name: 'Поиск книг', exact: true })
  await homeSearch.fill('эффективный')
  await homeSearch.press('Enter')
  await expect(page.getByRole('heading', { name: 'Эффективный Go', exact: true })).toBeVisible()
  await expect(page.getByRole('search').getByRole('combobox')).toHaveCount(0)
  expect(new URLSearchParams(api.catalogRequests.at(-1)).get('search')).toBe('эффективный')

  const catalogSearch = page.getByRole('textbox', { name: 'Поиск книг' })
  await catalogSearch.fill('Роб Пайк')
  await page.getByRole('button', { name: 'Найти', exact: true }).click()
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === 'Роб Пайк')
  await expect(page.getByRole('heading', { name: 'Эффективный Go', exact: true })).toBeVisible()
  expect(new URLSearchParams(api.catalogRequests.at(-1)).get('search')).toBe('Роб Пайк')
  expect(api.searchRequests).toHaveLength(0)
})

test('a shared q link finds the matching author without requesting PDF results', async ({ page }) => {
  const api = await installApi(page)
  const author = 'Дэниел Джей Барретт'
  Object.assign(api.books[0], { title: 'Linux Карманный справочник', author, description: author })
  Object.assign(api.books[1], { title: 'Колобок', author: 'Народ', description: author })

  await page.goto(`/catalog?${new URLSearchParams({ q: author })}`)

  await expect(page.getByRole('heading', { name: 'Linux Карманный справочник', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Колобок', exact: true })).toHaveCount(0)
  expect(api.searchRequests).toHaveLength(0)
})

test('default search looks inside PDFs after an empty title and author search', async ({ page }) => {
  const api = await installApi(page)
  const phrase = 'Уникальная фраза'
  for (const book of api.books) {
    book.topic = phrase
    book.description = phrase
  }
  const responses: string[] = []
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (response.ok() && (path === '/api/v1/books' || path === '/api/v1/search')) responses.push(path)
  })
  await page.goto('/')
  const search = page.getByRole('textbox', { name: 'Поиск книг' })
  await search.fill(phrase)
  await search.press('Enter')
  await expect(page.getByRole('link', { name: 'Открыть страницу 7 книги «Python 01»' })).toBeVisible()
  expect(responses).toEqual(['/api/v1/books', '/api/v1/search'])
  expect(new URLSearchParams(api.catalogRequests[0]).get('title_author_only')).toBe('true')

  await page.getByRole('button', { name: 'Далее', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Открыть страницу 7 книги «Python 21»' })).toBeVisible()
  expect(responses).toEqual(['/api/v1/books', '/api/v1/search', '/api/v1/search'])
  expect(new URLSearchParams(api.searchRequests[1].params).get('offset')).toBe('20')
})

test('an empty later catalog page does not trigger content search when the catalog has matches', async ({ page }) => {
  const api = await installApi(page)
  await page.goto('/catalog?search=Python&page=3')
  await expect(page.getByRole('heading', { name: 'Книги не найдены', exact: true })).toBeVisible()
  expect(new Set(api.catalogRequests.map((params) => new URLSearchParams(params).get('offset')))).toEqual(new Set(['0', '40']))
  expect(api.searchRequests).toHaveLength(0)
})

test('catalog restores query and page after reload and browser navigation', async ({ page }) => {
  await installApi(page)
  await page.goto('/catalog?q=Python&page=2')
  const search = page.getByRole('textbox', { name: 'Поиск книг' })
  await expect(search).toHaveValue('Python')
  await expect(page.getByRole('heading', { name: 'Python 21', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Назад', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(new URL(page.url()).searchParams.has('page')).toBe(false)
  await page.getByRole('button', { name: 'Далее', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 21', exact: true })).toBeVisible()
  await search.fill('Ничего')
  await page.getByRole('button', { name: 'Найти', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Книги не найдены', exact: true })).toBeVisible()
  expect(new URL(page.url()).searchParams.has('page')).toBe(false)
  await page.goBack()
  await expect(search).toHaveValue('Python')
  await expect(page.getByRole('heading', { name: 'Python 21', exact: true })).toBeVisible()
  await page.reload()
  await expect(search).toHaveValue('Python')
  await expect(page.getByRole('heading', { name: 'Python 21', exact: true })).toBeVisible()
})

test('deleting a book invalidates the previously visited public catalog', async ({ page }) => {
  const api = await installApi(page, { authenticated: true, admin: true })
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  const requestsBefore = api.catalogRequests.length
  await page.getByRole('link', { name: 'Админка', exact: true }).click()
  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Удалить книгу «Python 01»', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('удалена')
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Каталог', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Python 02', exact: true })).toBeVisible()
  expect(api.catalogRequests.length).toBeGreaterThan(requestsBefore)
})

test('uploading a book invalidates the public catalog and keeps the existing API payload', async ({ page }) => {
  const api = await installApi(page, { authenticated: true, admin: true })
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Админка', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить книгу', exact: true }).first().click()
  await page.getByLabel('Название *', { exact: true }).fill('Новая книга')
  await page.getByLabel('Автор *', { exact: true }).fill('Автор')
  await page.getByLabel('Тема / технология *', { exact: true }).fill('Python')
  await page.getByLabel('Описание *', { exact: true }).fill('Описание новой книги')
  await page.locator('input[type="file"]').nth(0).setInputFiles({ name: 'book.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') })
  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64') })
  await page.getByRole('button', { name: 'Загрузить книгу', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('загружена')
  expect(api.uploads).toHaveLength(1)
  expect(api.uploads[0]).toContain('name="level"\r\n\r\nbeginner')
  expect(api.uploads[0]).toContain('name="access_level"\r\n\r\nsubscription')
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Каталог', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Новая книга', exact: true })).toBeVisible()
})

test('a failed catalog search can be retried without falling back to content search', async ({ page }) => {
  const api = await installApi(page)
  api.catalogError = true
  await page.goto('/catalog?search=Python')
  await expect(page.getByRole('heading', { name: 'Не удалось выполнить поиск' })).toBeVisible()
  expect(api.searchRequests).toHaveLength(0)
  api.catalogError = false
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(api.searchRequests).toHaveLength(0)
})
