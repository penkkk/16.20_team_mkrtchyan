import { Link, Navigate, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookMarked, BookOpenText, ChevronRight, Clock3, LibraryBig, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { PageLayout } from '@/components/page-layout'
import { Button, buttonVariants } from '@/components/ui/button'
import { currentUserQueryKey, getCurrentUser, logout } from '@/features/auth/api/auth-api'
import { SubscriptionCard } from './subscription-card'

const profileSections = [
  { href: '#personal-info', label: 'Личные данные', icon: UserRound },
  { href: '#subscription', label: 'Подписка', icon: ShieldCheck },
  { href: '#library', label: 'Моя библиотека', icon: LibraryBig },
]

export function ProfilePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 0,
  })
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['subscription'] })
      queryClient.setQueryData(currentUserQueryKey, null)
      void navigate({ to: '/login' })
    },
  })

  if (userQuery.isPending) {
    return (
      <PageLayout mainId="profile-content">
        <div className="pixel-panel p-8 sm:p-12" role="status">
          <BookOpenText aria-hidden="true" className="size-8 text-muted-foreground" />
          <h1 className="mt-5 text-2xl font-semibold">Загружаем профиль</h1>
          <p className="mt-3 text-sm text-muted-foreground">Восстанавливаем сессию и получаем ваши данные…</p>
        </div>
      </PageLayout>
    )
  }

  if (userQuery.isError) {
    return (
      <PageLayout mainId="profile-content">
        <div className="pixel-panel max-w-xl p-6 sm:p-8" role="alert">
          <h1 className="text-2xl font-semibold">Не удалось загрузить профиль</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{userQuery.error.message}</p>
          <Button className="mt-6 h-10 px-4" disabled={userQuery.isFetching} onClick={() => void userQuery.refetch()}>
            {userQuery.isFetching ? 'Загружаем…' : 'Попробовать снова'}
          </Button>
        </div>
      </PageLayout>
    )
  }

  if (!userQuery.data) return <Navigate search={{ redirect: "/profile" }} to="/login" />

  const user = userQuery.data
  const nameParts = [user.name.trim(), user.surname.trim()].filter(Boolean)
  const fullName = nameParts.join(' ') || user.username
  const initials = nameParts.length
    ? nameParts.map((part) => Array.from(part)[0]).join('').toLocaleUpperCase('ru-RU')
    : Array.from(user.username).slice(0, 2).join('').toLocaleUpperCase('ru-RU')

  return (
    <PageLayout mainId="profile-content">
      <div className="mb-9 sm:mb-12">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Личный кабинет</p>
        <h1 className="pixel-heading mt-3 text-3xl font-semibold sm:text-4xl">Мой профиль</h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">Ваши данные, доступ к книгам и личная библиотека.</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <aside className="pixel-panel min-w-0 p-5 sm:p-6 lg:sticky lg:top-6" aria-label="Аккаунт">
          <div className="flex items-center gap-4 lg:block">
            <div className="grid size-16 shrink-0 place-items-center border-2 border-border bg-muted text-2xl font-semibold shadow-[4px_4px_0_var(--itlib-shadow-color)] lg:size-20" aria-hidden="true">{initials}</div>
            <div className="min-w-0 lg:mt-6">
              <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{fullName}</h2>
              <p className="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">@{user.username}</p>
              <span className="mt-3 inline-flex items-center gap-2 border border-border bg-muted px-2.5 py-1 text-xs">
                <UserRound aria-hidden="true" className="size-3.5" />
                {user.role === 'admin' ? 'Администратор' : 'Читатель'}
              </span>
            </div>
          </div>

          <nav className="mt-6 grid gap-1 border-y-2 border-border py-4" aria-label="Разделы профиля">
            {profileSections.map(({ href, label, icon: Icon }) => (
              <a className="flex min-h-11 items-center gap-3 px-2 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={href} key={href}>
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                {label}
                <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </a>
            ))}
          </nav>

          {user.role === 'admin' && <Link className="mt-4 flex min-h-11 items-center gap-3 px-2 text-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" to="/admin"><ShieldCheck aria-hidden="true" className="size-4" />Панель администратора</Link>}
          <Button className="mt-5 h-10 w-full justify-start gap-3 px-3" disabled={logoutMutation.isPending} onClick={() => logoutMutation.mutate()} variant="outline">
            <LogOut aria-hidden="true" className="size-4" />
            {logoutMutation.isPending ? 'Выходим…' : 'Выйти из аккаунта'}
          </Button>
          {logoutMutation.isError && <p className="mt-4 text-sm leading-6 text-destructive" role="alert">{logoutMutation.error.message}</p>}
        </aside>

        <div className="grid min-w-0 gap-6 lg:gap-8">
          <section aria-labelledby="personal-info-title" className="pixel-panel scroll-mt-6 p-5 sm:p-7" id="personal-info">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-5">
              <h2 className="flex items-center gap-3 text-xl font-semibold" id="personal-info-title"><UserRound aria-hidden="true" className="size-5" />Личные данные</h2>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5" />Редактирование — скоро</span>
            </div>
            <dl className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <ProfileField label="Имя" value={user.name} />
              <ProfileField label="Фамилия" value={user.surname} />
              <ProfileField label="Логин" value={user.username} />
              <ProfileField label="Электронная почта" value={user.email} />
              <ProfileField label="Telegram" value={user.tg_username ? `@${user.tg_username.replace(/^@/, '')}` : ''} />
            </dl>
          </section>

          <SubscriptionCard userId={user.id} />

          <section aria-labelledby="library-title" className="pixel-panel scroll-mt-6 p-5 sm:p-7" id="library">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-5">
              <h2 className="flex items-center gap-3 text-xl font-semibold" id="library-title"><LibraryBig aria-hidden="true" className="size-5" />Моя библиотека</h2>
              <span className="border border-border bg-muted px-2.5 py-1 text-xs">Скоро</span>
            </div>
            <div className="flex flex-col items-center px-1 py-8 text-center sm:py-10">
              <div className="grid size-16 place-items-center border-2 border-dashed border-border bg-muted"><BookMarked aria-hidden="true" className="size-7 text-muted-foreground" strokeWidth={1.5} /></div>
              <h3 className="mt-5 text-lg font-semibold">Место для ваших книг</h3>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">Скоро здесь можно будет собирать книги в личную библиотеку. А пока найдите следующую книгу в каталоге.</p>
              <Link className={buttonVariants({ variant: 'outline', className: 'mt-6 h-10 px-4' })} to="/catalog">Перейти в каталог<ArrowRight aria-hidden="true" className="size-4" /></Link>
            </div>
          </section>
        </div>
      </div>
    </PageLayout>
  )
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-2 text-sm font-medium leading-6 [overflow-wrap:anywhere]">{value.trim() || <span className="font-normal text-muted-foreground">Не указано</span>}</dd>
    </div>
  )
}
