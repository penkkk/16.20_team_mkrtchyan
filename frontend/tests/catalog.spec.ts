import { expect, test } from '@playwright/test'
import { installApi } from './api-fixture'

test('invalid URL parameters fall back to an unfiltered first page', async ({ page }) => {
  const api = await installApi(page)
  await page.goto('/catalog?q=%7B%22invalid%22%3Atrue%7D&page=-5')
  await expect(page.getByRole('textbox', { name: 'Поиск по названию, автору или теме' })).toHaveValue('')
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
  expect(new URLSearchParams(api.catalogRequests[0]).get('offset')).toBe('0')
})

test('catalog restores query and page after reload and browser navigation', async ({ page }) => {
  await installApi(page)
  await page.goto('/catalog?q=Python&page=2')
  const search = page.getByRole('textbox', { name: 'Поиск по названию, автору или теме' })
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

test('catalog recovers after a failed request', async ({ page }) => {
  const api = await installApi(page)
  api.catalogError = true
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: 'Не удалось загрузить каталог' })).toBeVisible()
  api.catalogError = false
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Python 01', exact: true })).toBeVisible()
})
