import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpenText,
  LockKeyhole,
  Mail,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { login, currentUserQueryKey } from '@/features/auth/api/auth-api'
import { AuthInput } from './auth-input'
import { AuthLayout } from './auth-layout'
import { OAuthButtons } from './oauth-buttons'
import { getSafeRedirect } from '../model/auth-search'

export function LoginPage({ redirectTo }: { redirectTo?: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [loginValue, setLoginValue] = useState('')
  const [password, setPassword] = useState('')

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: (result) => {
      queryClient.setQueryData(currentUserQueryKey, result.user)
      void navigate({ href: getSafeRedirect(redirectTo) ?? '/profile', replace: true })
    },
  })

  const error =
    loginMutation.error instanceof Error
      ? loginMutation.error.message
      : loginMutation.isError
        ? 'Не удалось войти.'
        : null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    loginMutation.mutate({
      login: loginValue.trim(),
      password,
    })
  }


  return (
    <AuthLayout>
      <section className="grid w-full max-w-5xl items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <div className="hidden max-w-xl lg:block">
          <h1 className="pixel-heading max-w-lg text-5xl leading-tight font-medium">
            Библиотека с IT книгами для учебы и командной работы.
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
            Войдите, чтобы продолжить работу с книгами, профилем.
          </p>
        </div>

        <div className="pixel-panel w-full max-w-[460px] justify-self-end rounded-2xl border p-6 text-card-foreground sm:p-8">
          <div className="mb-8 flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-xl border border-border bg-muted">
              <BookOpenText className="size-5 text-(--itlib-icon-color)" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium tracking-[0.14em] text-muted-foreground uppercase">
                ITLib
              </p>
              <h2 className="text-2xl font-medium text-foreground">Вход в аккаунт</h2>
            </div>
          </div>


          <form className="grid gap-5" onSubmit={handleSubmit}>
            <Field
              autoComplete="username"
              icon={Mail}
              label="Email или логин"
              name="login"
              placeholder="name@example.com"
              value={loginValue}
              onChange={setLoginValue}
            />

            <Field
              autoComplete="current-password"
              icon={LockKeyhole}
              label="Пароль"
              name="password"
              placeholder="Введите пароль"
              type="password"
              value={password}
              onChange={setPassword}
            />

            {error ? (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button className="h-11 rounded-md text-base mt-3" disabled={loginMutation.isPending} type="submit">
              {loginMutation.isPending ? 'Входим...' : 'Войти'}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </form>

          <OAuthButtons disabled={loginMutation.isPending} mode="login" redirectTo={redirectTo} />

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Нет аккаунта?{' '}
            <Link className="font-medium text-foreground underline underline-offset-4" search={{ redirect: redirectTo }} to="/register">
              Зарегистрироваться
            </Link>
          </p>
        </div>
      </section>
    </AuthLayout>
  )
}

type FieldProps = {
  autoComplete: string
  icon: LucideIcon
  label: string
  name: string
  onChange: (value: string) => void
  placeholder: string
  type?: 'text' | 'password'
  value: string
}

function Field({
  autoComplete,
  icon: Icon,
  label,
  name,
  onChange,
  placeholder,
  type = 'text',
  value,
}: FieldProps) {
  return (
    <div className="grid gap-2 text-sm font-medium text-foreground">
      <label htmlFor={name}>{label}</label>
      <AuthInput
        autoComplete={autoComplete}
        icon={Icon}
        id={name}
        name={name}
        placeholder={placeholder}
        required
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}
