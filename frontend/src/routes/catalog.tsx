import { createFileRoute } from '@tanstack/react-router'
import { CatalogPage } from '@/features/catalog/ui/catalog-page'

export const Route = createFileRoute('/catalog')({ component: CatalogPage })
