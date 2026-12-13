import { Search } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { FormEvent } from 'react'
import { catalogSearchParams } from '@/features/catalog/model/catalog-search'
import { maxSearchLength } from '@/features/catalog/model/content-search'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"

export function HeroSearch() {
  const navigate = useNavigate()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    void navigate({ to: '/catalog', search: catalogSearchParams(query, 'catalog') })
  }

  return (
    <form
      className="mx-auto mt-8 w-full max-w-2xl"
      onSubmit={submit}
      role="search"
    >
      <InputGroup className="h-12 pixel-frame outline-0">
        <InputGroupInput aria-label="Поиск книг" placeholder="Название, автор или фраза из книги" maxLength={maxSearchLength} name="q" className="ml-1" />
        <InputGroupAddon>
          <Search aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          <kbd className="mr-2 text-xs text-muted-foreground">Enter</kbd>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
