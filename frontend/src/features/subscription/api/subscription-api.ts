import { authenticatedFetch } from '@/features/auth/api/auth-api'

export type Subscription = {
  active: boolean
  starts_at: string | null
  expires_at: string | null
}

export async function subscriptionRequest(method: 'GET' | 'POST' | 'DELETE' = 'GET'): Promise<Subscription> {
  const response = await authenticatedFetch('/subscription', { method })
  if (!response.ok) throw new Error('Не удалось обновить данные подписки. Попробуйте ещё раз.')
  return response.json() as Promise<Subscription>
}
