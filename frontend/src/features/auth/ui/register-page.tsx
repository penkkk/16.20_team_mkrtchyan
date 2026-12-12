import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  AtSign,
  BookOpenText,
  LockKeyhole,
  Mail,
  User,
  type LucideIcon,
} from 'lucide-react'
import {
  useForm,
  type FieldError,
  type SubmitHandler,
  type UseFormRegisterReturn,
} from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { registerUser, currentUserQueryKey, type RegisterPayload } from '@/features/auth/api/auth-api'
import { registerSchema, type RegisterFormValues } from '@/features/auth/model/auth-schemas'
import { AuthInput } from './auth-input'
import { AuthLayout } from './auth-layout'
import { OAuthButtons } from './oauth-buttons'
import { getSafeRedirect } from '../model/auth-search'

export function RegisterPage({ redirectTo }: { redirectTo?: string }) {
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)

  const navigate = useNavigate()
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      name: '',
      password: '',
      surname: '',
      tg_username: '',
      username: '',
    },
  })

  const registerMutation = useMutation({
    mutationFn: registerUser,
    onSuccess: (result) => {
      queryClient.setQueryData(currentUserQueryKey, result.user)
      void navigate({ href: getSafeRedirect(redirectTo) ?? '/profile', replace: true })
    },
  })

  const submitRegister: SubmitHandler<RegisterFormValues> = (values) => {
    const payload: RegisterPayload = {
      email: values.email.trim(),
      name: values.name.trim(),
      password: values.password,
      surname: values.surname.trim(),
      username: values.username.trim(),
    }

    const tgUsername = values.tg_username?.trim()
    if (tgUsername) {
      payload.tg_username = tgUsername
    }

    registerMutation.mutate(payload)
  }

  const requestError =
    registerMutation.error instanceof Error
      ? registerMutation.error.message
      : registerMutation.isError
        ? 'Не удалось зарегистрироваться.'
        : null

  return (
    <AuthLayout>
      <section className="grid w-full max-w-5xl items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(390px,460px)]">
        <div className="hidden max-w-xl lg:block">
          <h1 className="pixel-heading max-w-lg text-5xl leading-tight font-medium">
            Создайте аккаунт и соберите свою учебную библиотеку.
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-muted-foreground">
            Регистрация откроет профиль, сохраненные материалы и персональные возможности ITLib.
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
              <h2 className="text-2xl font-medium text-foreground">Создать аккаунт</h2>
            </div>
          </div>

          {showForm ? (
            <form className="grid gap-4" onSubmit={form.handleSubmit(submitRegister)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  autoComplete="given-name"
                  error={form.formState.errors.name}
                  icon={User}
                  label="Имя"
                  placeholder="Иван"
                  registration={form.register('name')}
                />
                <FormField
                  autoComplete="family-name"
                  error={form.formState.errors.surname}
                  icon={User}
                  label="Фамилия"
                  placeholder="Иванов"
                  registration={form.register('surname')}
                />
              </div>

              <FormField
                autoComplete="username"
                error={form.formState.errors.username}
                icon={AtSign}
                label="Логин"
                placeholder="ivan_2026"
                registration={form.register('username')}
              />

              <FormField
                autoComplete="email"
                error={form.formState.errors.email}
                icon={Mail}
                label="Email"
                placeholder="name@example.com"
                registration={form.register('email')}
                type="email"
              />

              <FormField
                autoComplete="off"
                error={form.formState.errors.tg_username}
                icon={AtSign}
                label="Telegram"
                placeholder="username"
                registration={form.register('tg_username')}
              />

              <FormField
                autoComplete="new-password"
                error={form.formState.errors.password}
                icon={LockKeyhole}
                label="Пароль"
                placeholder="Минимум 8 символов"
                registration={form.register('password')}
                type="password"
              />

              {requestError ? (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {requestError}
                </p>
              ) : null}

              <Button className="mt-1 h-11 rounded-md text-base" disabled={registerMutation.isPending} type="submit">
                {registerMutation.isPending ? 'Создаем...' : 'Создать аккаунт'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </form>
          ) : (
            <div className="grid gap-3 sm:grid-cols-1 my-6">
              <p className="mb-2 text-sm text-muted-foreground">
                Выберите удобный способ создания аккаунта
              </p>
              <OAuthButtons mode="register" redirectTo={redirectTo} />
              <Button className="mt-5 h-11" onClick={() => setShowForm(true)} type="button">Создать аккаунт по email</Button>
            </div>
          )}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Уже есть аккаунт?{' '}
            <Link className="font-medium text-foreground underline underline-offset-4" search={{ redirect: redirectTo }} to="/login">
              Войти
            </Link>
          </p>
        </div>
      </section>
    </AuthLayout>
  )
}

type FormFieldProps = {
  autoComplete: string
  error?: FieldError
  icon: LucideIcon
  label: string
  placeholder: string
  registration: UseFormRegisterReturn
  type?: 'email' | 'password' | 'text'
}

function FormField({
  autoComplete,
  error,
  icon: Icon,
  label,
  placeholder,
  registration,
  type = 'text',
}: FormFieldProps) {
  const inputId = registration.name

  return (
    <div className="grid gap-2 text-sm font-medium text-foreground">
      <label htmlFor={inputId}>{label}</label>
      <AuthInput
        aria-describedby={error ? `${inputId}-error` : undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        icon={Icon}
        id={inputId}
        placeholder={placeholder}
        type={type}
        {...registration}
      />
      {error ? <span className="text-xs font-normal text-destructive" id={`${inputId}-error`}>{error.message}</span> : null}
    </div>
  )
}

