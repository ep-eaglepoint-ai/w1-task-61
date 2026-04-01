import { describe, expect, it } from 'vitest'

import { applyCollectionView } from '../src/lib/collections.js'

describe('collection view helper', () => {
  const items = [
    { id: 'a', status: 'generated', created_at: '2026-04-01T10:00:00.000Z', total_minor: 1500 },
    { id: 'b', status: 'issued', created_at: '2026-04-03T10:00:00.000Z', total_minor: 3500 },
    { id: 'c', status: 'overdue', created_at: '2026-04-02T10:00:00.000Z', total_minor: 2500 },
  ]

  it('sorts legacy collection responses without pagination', () => {
    const result = applyCollectionView(items, {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (item) => item.created_at,
        total_minor: (item) => item.total_minor,
      },
      sortBy: 'total_minor',
      sortOrder: 'asc',
    })

    expect(Array.isArray(result)).toBe(true)
    expect((result as typeof items).map((item) => item.id)).toEqual(['a', 'c', 'b'])
  })

  it('builds paginated collection payloads when page options are present', () => {
    const result = applyCollectionView(items, {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (item) => item.created_at,
        total_minor: (item) => item.total_minor,
      },
      page: 2,
      pageSize: 1,
      sortBy: 'created_at',
      sortOrder: 'desc',
    })

    expect(result).toMatchObject({
      page: 2,
      page_size: 1,
      total: 3,
      total_pages: 3,
      items: [{ id: 'c' }],
    })
  })
})
