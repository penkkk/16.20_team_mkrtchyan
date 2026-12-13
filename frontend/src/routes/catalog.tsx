import { createFileRoute } from '@tanstack/react-router'
import { CatalogPage } from '@/features/catalog/ui/catalog-page'
import { parseCatalogSearch } from '@/features/catalog/model/catalog-search'

export const Route = createFileRoute('/catalog')({
  validateSearch: parseCatalogSearch,
  component: CatalogRoute,
})

function CatalogRoute() {
  const { search, q, page = 1 } = Route.useSearch()
  return <CatalogPage page={page} search={search ?? q ?? ''} scope={q ? 'content' : 'catalog'} />
}
