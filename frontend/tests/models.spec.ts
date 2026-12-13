import { expect, test } from '@playwright/test'
import { getSafeRedirect, parseAuthSearch } from '../src/features/auth/model/auth-search'
import { parseCatalogSearch } from '../src/features/catalog/model/catalog-search'

test('catalog search accepts shared links and ignores invalid page values', () => {
  expect(parseCatalogSearch({ q: ' Python ', page: '2' })).toEqual({ search: 'Python', page: 2 })
  expect(parseCatalogSearch({ search: ' Python ', page: '7' })).toEqual({ search: 'Python', page: 7 })
  expect(parseCatalogSearch({ q: ' Python ', page: '7' })).toEqual({ search: 'Python', page: 7 })
  for (const page of [-1, 0, 'abc', 'Infinity', 1.5, {}, [], Number.MAX_SAFE_INTEGER]) {
    expect(parseCatalogSearch({ q: '', page })).toEqual({})
  }
  expect(parseCatalogSearch({ q: { title: 'Python' }, page: 1 })).toEqual({})
})

test('auth return path preserves internal destinations and rejects external URLs and loops', () => {
  expect(getSafeRedirect('/reader/book-1?view=full#page=2')).toBe('/reader/book-1?view=full#page=2')
  for (const redirect of ['https://example.com', '//example.com', '/\\example.com', '/login', '/register/', '/foo/../login', '/\nexample.com', ' /catalog', {}, undefined]) {
    expect(parseAuthSearch({ redirect })).toEqual({})
  }
  expect(parseAuthSearch({ redirect: '/catalog?q=Python&page=2' })).toEqual({ redirect: '/catalog?q=Python&page=2' })
})
