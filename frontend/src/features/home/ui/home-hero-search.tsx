import { Search } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { FormEvent } from 'react'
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
      void navigate({ to: '/catalog', search: query ? { q: query } : {} })
    }

    return (
    <form
      className="mx-auto mt-8 flex w-full max-w-2xl flex-col gap-3 sm:flex-row justify-center"
      onSubmit={submit}
    >  
    <InputGroup className="h-12 pixel-frame outline-0" >
      <InputGroupInput aria-label="Поиск книг" placeholder="Поиск по содержимому книг..." maxLength={maxSearchLength} name='q' className='ml-1'/>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupAddon align="inline-end">
        <kbd className="text-xs text-muted-foreground mr-2">Enter</kbd>
      </InputGroupAddon>
    </InputGroup>
    </form>
    )
}
