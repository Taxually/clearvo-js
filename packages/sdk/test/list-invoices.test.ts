// listInvoices: cursor params and the nested pagination block GET /v1/invoices returns.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client';
import type { ListInvoicesResponse } from '../src/types';

describe('listInvoices', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it('sends before_id and returns pagination nested, with hasNext/hasPrev', async () => {
    const body: ListInvoicesResponse = {
      invoices: [{ id: 'inv_3' }, { id: 'inv_2' }],
      pagination: { limit: 2, hasNext: true, hasPrev: false, nextCursor: 'inv_2', prevCursor: 'inv_3' },
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
    global.fetch = fetchMock as unknown as typeof fetch;

    const out = await new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' }).listInvoices({ beforeId: 'inv_1', limit: 2 });

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/v1/invoices');
    expect(url.searchParams.get('before_id')).toBe('inv_1');
    expect(url.searchParams.get('limit')).toBe('2');
    expect(out.pagination.hasPrev).toBe(false);
    expect(out.pagination.hasNext).toBe(true);
    expect(out.pagination.prevCursor).toBe('inv_3');
    expect(out.pagination.nextCursor).toBe('inv_2');
    expect(out.pagination.total).toBeUndefined();
  });

  it('types offset-mode totals as optional fields of pagination', () => {
    const offset: ListInvoicesResponse = {
      invoices: [],
      pagination: { total: 0, page: 1, limit: 50, pages: 0, hasNext: false, hasPrev: false, nextCursor: null, prevCursor: null },
    };
    expect(offset.pagination.pages).toBe(0);
  });
});
