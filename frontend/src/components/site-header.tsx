import { useRef, useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, BookOpenText, Menu, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button, buttonVariants } from '@/components/ui/button'
import { currentUserQueryKey, getCurrentUser } from '@/features/auth/api/auth-api'
import { getSafeRedirect } from '@/features/auth/model/auth-search'
import { cn } from '@/lib/utils'

const navigation = [
  { to: '/catalog', label: 'Каталог' },
  { to: '/', hash: 'featured', label: 'Популярное' },
  { to: '/about', label: 'О библиотеке' },
] as const
const navLinkClass = 'flex min-h-11 items-center px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function SiteHeader({ floating = false }: { floating?: boolean }) {
  const href = useLocation({ select: (location) => location.href })
  return <HeaderContent floating={floating} key={href} />
}

function HeaderContent({ floating }: { floating: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const userQuery = useQuery({ queryKey: currentUserQueryKey, queryFn: getCurrentUser, retry: false })
  const isAdmin = userQuery.data?.role === 'admin'

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <header
      className={cn('z-20 mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6', floating ? 'absolute inset-x-0 top-0' : 'relative')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          closeMenu()
          menuButtonRef.current?.focus()
        }
      }}
    >
      <div className="pixel-frame px-3 sm:px-5">
        <div className="flex min-h-16 items-center justify-between gap-2">
          <Link aria-label="ITLib — на главную" className="flex shrink-0 items-center gap-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-3" to="/">
            <BookOpenText aria-hidden="true" className="size-6 text-(--itlib-icon-color)" />
            <span className="hidden text-base min-[360px]:inline">ITLib</span>
          </Link>
          <nav aria-label="Основная навигация" className="hidden items-center lg:flex">
            {navigation.map(({ label, to, ...props }) => <Link activeOptions={{ exact: true }} activeProps={{ 'aria-current': 'page', className: 'text-foreground' }} className={navLinkClass} key={label} to={to} {...props}>{label}</Link>)}
            {isAdmin && <Link activeProps={{ 'aria-current': 'page' }} className={navLinkClass} to="/admin">Админка</Link>}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link
              activeProps={{ 'aria-current': 'page' }}
              className={buttonVariants({ className: 'h-10 gap-1.5 px-3 sm:px-4' })}
              search={userQuery.data ? {} : { redirect: getLoginReturnPath() }}
              to={userQuery.data ? '/profile' : '/login'}
            >
              {userQuery.data ? 'Профиль' : 'Войти'}
              <ArrowUpRight aria-hidden="true" className="hidden size-4 sm:block" />
            </Link>
            <Button
              aria-controls="mobile-navigation"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
              className="size-10 lg:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              ref={menuButtonRef}
              type="button"
              variant="outline"
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
          </div>
        </div>
        {menuOpen && (
          <nav aria-label="Мобильная навигация" className="grid gap-1 border-t-2 border-border py-3 lg:hidden" id="mobile-navigation">
            {navigation.map(({ label, to, ...props }) => <Link className={navLinkClass} key={label} onClick={closeMenu} to={to} {...props}>{label}</Link>)}
            {isAdmin && <Link className={navLinkClass} onClick={closeMenu} to="/admin">Админка</Link>}
          </nav>
        )}
      </div>
    </header>
  )
}

function getLoginReturnPath() {
  const { pathname, search, hash } = window.location
  return ['/login', '/register'].includes(pathname)
    ? getSafeRedirect(new URLSearchParams(search).get('redirect'))
    : `${pathname}${search}${hash}`
}
