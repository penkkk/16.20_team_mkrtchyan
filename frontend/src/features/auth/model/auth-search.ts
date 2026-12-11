export type AuthSearch = { redirect?: string }

export function getSafeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return
  if (Array.from(value).some((character) => character.charCodeAt(0) <= 0x20 || character.charCodeAt(0) === 0x7f)) return
  const base = 'https://itlib.local'
  try {
    const url = new URL(value, base)
    if (url.origin !== base || ['/login', '/register'].includes(url.pathname.replace(/\/+$/, ''))) return
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return
  }
}

export function parseAuthSearch(search: Record<string, unknown>): AuthSearch {
  const redirect = getSafeRedirect(search.redirect)
  return { redirect }
}
