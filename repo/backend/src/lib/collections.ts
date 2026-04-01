import type { CollectionPage } from '@leaseops/shared'

export type SortDirection = 'asc' | 'desc'

export interface CollectionViewOptions<T> {
  defaultSortBy: string
  sortAccessors: Record<string, (item: T) => number | string | null | undefined>
  page?: number
  pageSize?: number
  sortBy?: string
  sortOrder?: SortDirection
}

function compareValues(left: number | string | null | undefined, right: number | string | null | undefined): number {
  if (left == null && right == null) {
    return 0
  }

  if (left == null) {
    return 1
  }

  if (right == null) {
    return -1
  }

  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }

  return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' })
}

export function readQueryString(input: unknown): string | undefined {
  if (Array.isArray(input)) {
    return readQueryString(input[0])
  }

  if (typeof input !== 'string') {
    return undefined
  }

  const trimmed = input.trim()
  return trimmed ? trimmed : undefined
}

export function readQueryNumber(input: unknown): number | undefined {
  const value = readQueryString(input)

  if (!value) {
    return undefined
  }

  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function readSortDirection(input: unknown): SortDirection | undefined {
  const value = readQueryString(input)?.toLowerCase()
  return value === 'asc' || value === 'desc' ? value : undefined
}

export function wantsPagedResponse(query: Record<string, unknown>): boolean {
  return query.page !== undefined || query.page_size !== undefined
}

export function clampPage(value: number | undefined): number {
  if (!value || value < 1) {
    return 1
  }

  return value
}

export function clampPageSize(value: number | undefined): number {
  if (!value || value < 1) {
    return 10
  }

  return Math.min(value, 100)
}

export function applyCollectionView<T>(items: T[], options: CollectionViewOptions<T>): T[] | CollectionPage<T> {
  const sortBy = options.sortBy && options.sortAccessors[options.sortBy] ? options.sortBy : options.defaultSortBy
  const sortOrder = options.sortOrder ?? 'desc'
  const accessor = options.sortAccessors[sortBy] ?? options.sortAccessors[options.defaultSortBy]

  const sorted = [...items].sort((left, right) => {
    const result = compareValues(accessor(left), accessor(right))
    return sortOrder === 'asc' ? result : result * -1
  })

  if (options.page === undefined && options.pageSize === undefined) {
    return sorted
  }

  const page = clampPage(options.page)
  const pageSize = clampPageSize(options.pageSize)
  const total = sorted.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = (page - 1) * pageSize

  return {
    items: sorted.slice(start, start + pageSize),
    total,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    sort_by: sortBy,
    sort_order: sortOrder,
  }
}

export function includesText(value: string | null | undefined, query: string): boolean {
  return (value ?? '').toLowerCase().includes(query.toLowerCase())
}

export function matchesAnyText(query: string | undefined, values: Array<string | null | undefined>): boolean {
  if (!query) {
    return true
  }

  return values.some((value) => includesText(value, query))
}
