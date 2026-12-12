import { expect, test } from '@playwright/test'
import { installApi } from './api-fixture'

test('unknown route shows a useful 404 with working navigation', async ({ page }) => {
  await installApi(page)
  await page.goto('/missing-page')
  await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible()
  await page.getByRole('link', { name: 'В каталог', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Каталог книг', exact: true })).toBeVisible()
})

test('route error retries the failed loader', async ({ page }) => {
  const api = await installApi(page, { authenticated: true, admin: true, userError: true })
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Не удалось открыть страницу' })).toBeVisible()
  api.userError = false
  await page.getByRole('button', { name: 'Попробовать снова', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Управление библиотекой', exact: true })).toBeVisible()
})

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('menu supports Escape, navigation and closes after changing the route', async ({ page }) => {
    await installApi(page)
    await page.goto('/catalog')
    const openMenu = page.getByRole('button', { name: 'Открыть меню', exact: true })
    await openMenu.click()
    await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible()
    await page.getByRole('button', { name: 'Закрыть меню', exact: true }).press('Escape')
    await expect(openMenu).toBeFocused()
    await openMenu.click()
    await page.getByRole('navigation', { name: 'Мобильная навигация' }).getByRole('link', { name: 'О библиотеке', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Книги по IT в одном месте' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('registration password toggle preserves validation and does not submit', async ({ page }) => {
    const api = await installApi(page)
    await page.goto('/register')
    await page.getByRole('button', { name: 'Создать аккаунт по email', exact: true }).click()
    const password = page.getByLabel('Пароль', { exact: true })
    await password.fill('short')
    await page.getByRole('button', { name: 'Показать пароль', exact: true }).click()
    await expect(password).toHaveValue('short')
    await expect(password).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Создать аккаунт', exact: true }).click()
    await expect(page.getByText('Минимум 8 символов', { exact: true })).toBeVisible()
    expect(api.authRequests).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
})
