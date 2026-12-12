import { expect, test, type Route } from '@playwright/test'
import { installApi } from './api-fixture'

for (const admin of [false, true]) {
  test(`${admin ? 'administrator' : 'regular user'} opens and can download a book from the catalog`, async ({ page }) => {
    await installApi(page, { authenticated: true, admin })
    await page.goto('/catalog')
    const path = admin ? '/api/v1/admin/books/book-1/download' : '/api/v1/books/book-1/read'
    const fileResponse = page.waitForResponse((response) => new URL(response.url()).pathname === path)
    await page.getByRole('link', { name: 'Читать книгу «Python 01»', exact: true }).click()
    const response = await fileResponse
    expect(response.status()).toBe(200)
    expect(response.request().headers().authorization).toBe('Bearer test-token')
    await expect(page.getByRole('heading', { name: admin ? 'Python' : 'Книга', exact: true })).toBeVisible()
    await expect(page.locator('#pdf-viewer')).toHaveAttribute('src', /^blob:.*#toolbar=1&navpanes=0$/)
    const download = page.getByRole('link', { name: 'Скачать', exact: true })
    await expect(download).toHaveAttribute('href', /^blob:/)
    await expect(download).toHaveAttribute('download', admin ? 'Python.pdf' : 'Книга.pdf')
    const downloaded = page.waitForEvent('download')
    await download.click()
    expect((await downloaded).suggestedFilename()).toBe(admin ? 'Python.pdf' : 'Книга.pdf')
  })
}

test('regular user sees the subscription error and can retry reading after access is granted', async ({ page }) => {
  await installApi(page, { authenticated: true })
  const path = '**/api/v1/books/book-1/read'
  const denyRead = (route: Route) => route.fulfill({ status: 403, json: { error: 'subscription required' } })
  await page.route(path, denyRead)
  await page.goto('/reader/book-1')
  await expect(page.getByRole('alert')).toContainText('Для чтения этой книги нужна активная подписка.')
  await expect(page.locator('#pdf-viewer')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Скачать', exact: true })).toHaveCount(0)
  await page.unroute(path, denyRead)
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(page.locator('#pdf-viewer')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Скачать', exact: true })).toBeVisible()
})
