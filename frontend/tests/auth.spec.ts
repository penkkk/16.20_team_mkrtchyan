import { expect, test } from '@playwright/test'
import { installApi } from './api-fixture'

test('login keeps the selected book and password toggle does not submit', async ({ page }) => {
  const api = await installApi(page)
  await page.goto('/reader/book-1')
  await expect(page.getByRole('heading', { name: 'Вход в аккаунт' })).toBeVisible()
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/reader/book-1')
  await page.getByLabel('Email или логин', { exact: true }).fill('reader')
  const password = page.getByLabel('Пароль', { exact: true })
  await password.fill('Test-password-42')
  await page.getByRole('button', { name: 'Показать пароль', exact: true }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await expect(password).toHaveValue('Test-password-42')
  await page.getByRole('button', { name: 'Скрыть пароль', exact: true }).press('Enter')
  await expect(password).toHaveAttribute('type', 'password')
  expect(api.authRequests).toBe(0)
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await expect(page).toHaveURL(/\/reader\/book-1$/)
  await expect(page.getByRole('heading', { name: 'Книга', exact: true })).toBeVisible()
})

test('registration preserves return path across switching auth forms', async ({ page }) => {
  await installApi(page)
  await page.goto('/login?redirect=%2Freader%2Fbook-2')
  await page.getByRole('link', { name: 'Зарегистрироваться', exact: true }).click()
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/reader/book-2')
  await page.getByRole('button', { name: 'Создать аккаунт по email', exact: true }).click()
  await page.getByLabel('Имя', { exact: true }).fill('Иван')
  await page.getByLabel('Фамилия', { exact: true }).fill('Иванов')
  await page.getByLabel('Логин', { exact: true }).fill('reader')
  await page.getByLabel('Email', { exact: true }).fill('reader@example.com')
  await page.getByLabel('Пароль', { exact: true }).fill('Test-password-42')
  await page.getByRole('button', { name: 'Создать аккаунт', exact: true }).click()
  await expect(page).toHaveURL(/\/reader\/book-2$/)
})

test('external return URL falls back to the profile', async ({ page }) => {
  await installApi(page)
  await page.goto('/login?redirect=%2F%2Fexample.com')
  await page.getByLabel('Email или логин', { exact: true }).fill('reader')
  await page.getByLabel('Пароль', { exact: true }).fill('Test-password-42')
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await expect(page).toHaveURL(/\/profile$/)
})

test('OAuth keeps the internal destination without contacting the provider', async ({ page }) => {
  await installApi(page)
  await page.goto('/login?redirect=%2Freader%2Fbook-3')
  await page.getByRole('button', { name: 'Google', exact: true }).click()
  await expect(page).toHaveURL(/\/auth\/google\/start\?/)
  expect(new URL(page.url()).searchParams.get('return_url')).toBe('/reader/book-3')
})

test('logout updates shared navigation and protects the profile', async ({ page }) => {
  await installApi(page, { authenticated: true, admin: true })
  await page.goto('/profile')
  await expect(page.getByRole('link', { name: 'Админка', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Выйти из аккаунта', exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/login')
  await expect(page.getByRole('link', { name: 'Админка', exact: true })).toHaveCount(0)
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: 'Вход в аккаунт', exact: true })).toBeVisible()
})
