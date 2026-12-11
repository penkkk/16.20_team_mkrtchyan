import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Check, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { subscriptionRequest } from '@/features/subscription/api/subscription-api'

export function SubscriptionCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const [confirmCancellation, setConfirmCancellation] = useState(false)
  const subscriptionKey = ['subscription', userId] as const
  const subscriptionQuery = useQuery({
    queryKey: subscriptionKey,
    queryFn: () => subscriptionRequest(),
    retry: false,
    staleTime: 0,
  })
  const subscriptionMutation = useMutation({
    mutationFn: (method: 'POST' | 'DELETE') => subscriptionRequest(method),
    onSuccess: (subscription) => {
      queryClient.setQueryData(subscriptionKey, subscription)
      setConfirmCancellation(false)
    },
  })
  const subscription = subscriptionQuery.data
  const expiresAt = subscription?.expires_at ? new Date(subscription.expires_at) : null
  const expirationDate = expiresAt && !Number.isNaN(expiresAt.getTime())
    ? expiresAt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <section aria-labelledby="subscription-title" className="pixel-panel scroll-mt-6 p-5 sm:p-7" id="subscription">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-5">
        <h2 className="flex items-center gap-3 text-xl font-semibold" id="subscription-title"><ShieldCheck aria-hidden="true" className="size-5" />Подписка</h2>
        {subscription && !subscriptionQuery.isError && <span className="inline-flex items-center gap-1.5 border border-border bg-muted px-2.5 py-1 text-xs">{subscription.active && <Check aria-hidden="true" className="size-3.5" />}{subscription.active ? 'Активна' : 'Не активна'}</span>}
      </div>

      {subscriptionQuery.isPending ? (
        <p className="mt-6 text-sm text-muted-foreground" role="status">Загружаем статус подписки…</p>
      ) : subscriptionQuery.isError ? (
        <div className="mt-6" role="alert">
          <p className="text-sm leading-6 text-muted-foreground">Не удалось загрузить статус подписки. Попробуйте ещё раз.</p>
          <Button className="mt-4 h-10 px-4" disabled={subscriptionQuery.isFetching} onClick={() => void subscriptionQuery.refetch()} variant="outline">{subscriptionQuery.isFetching ? 'Загружаем…' : 'Повторить'}</Button>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-start gap-4">
            <div className="hidden size-12 shrink-0 place-items-center border-2 border-border bg-muted sm:grid"><ShieldCheck aria-hidden="true" className="size-6" strokeWidth={1.5} /></div>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold">{subscription?.active ? 'Доступ к книгам открыт' : 'Больше книг для ваших задач'}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{subscription?.active ? 'Читайте бесплатные книги и книги по подписке прямо в браузере.' : 'Бесплатные книги уже доступны. Активируйте подписку, чтобы читать и книги с доступом по подписке.'}</p>
              {subscription?.active && expirationDate && <p className="mt-3 text-sm">Действует до <time dateTime={subscription.expires_at!}>{expirationDate}</time></p>}
            </div>
          </div>

          {confirmCancellation && subscription?.active ? (
            <div className="mt-6 border-2 border-border bg-muted p-4" role="group" aria-labelledby="cancel-subscription-title">
              <h3 className="text-sm font-semibold" id="cancel-subscription-title">Отменить подписку?</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Доступ к книгам по подписке прекратится сразу. Бесплатные книги останутся доступны.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button className="h-10 px-4" disabled={subscriptionMutation.isPending} onClick={() => subscriptionMutation.mutate('DELETE')} variant="outline">{subscriptionMutation.isPending ? 'Отменяем…' : 'Подтвердить отмену'}</Button>
                <Button className="h-10 px-4" disabled={subscriptionMutation.isPending} onClick={() => { setConfirmCancellation(false); subscriptionMutation.reset() }}>Оставить подписку</Button>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Button className="h-10 px-4" disabled={subscriptionMutation.isPending} onClick={() => {
                subscriptionMutation.reset()
                if (subscription?.active) setConfirmCancellation(true)
                else subscriptionMutation.mutate('POST')
              }} variant={subscription?.active ? 'outline' : 'default'}>
                {subscriptionMutation.isPending ? 'Активируем…' : subscription?.active ? 'Отменить подписку' : 'Активировать подписку'}
              </Button>
              <Link className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" to="/catalog">Выбрать книгу<ArrowUpRight aria-hidden="true" className="size-4" /></Link>
            </div>
          )}
          {subscriptionMutation.isSuccess && <p className="mt-4 text-sm" role="status">{subscriptionMutation.data.active ? 'Подписка активирована.' : 'Подписка отменена.'}</p>}
          {subscriptionMutation.isError && <p className="mt-4 text-sm leading-6 text-destructive" role="alert">{subscriptionMutation.error.message}</p>}
        </>
      )}
    </section>
  )
}
