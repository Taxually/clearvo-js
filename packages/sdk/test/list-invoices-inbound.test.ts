import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client.js';

describe('ClearvoClient.listInvoices inbound retrieval', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it('sends direction, receivedAfter and cursor as query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ invoices: [], total: 0, nextCursor: null, prevCursor: null }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    const client = new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' });
    await client.listInvoices({ direction: 'inbound', receivedAfter: '2026-12-01T00:00:00.000Z', afterId: 'inv-9', limit: 50 });
    const [url, opts] = fetchMock.mock.calls[0];
    const u = new URL(url as string);
    expect(u.pathname).toBe('/v1/invoices');
    expect(u.searchParams.get('direction')).toBe('inbound');
    expect(u.searchParams.get('receivedAfter')).toBe('2026-12-01T00:00:00.000Z');
    expect(u.searchParams.get('after_id')).toBe('inv-9');
    expect(u.searchParams.get('limit')).toBe('50');
    expect(opts.method).toBe('GET');
  });

  it('omits direction and receivedAfter when not given', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ invoices: [], total: 0, nextCursor: null, prevCursor: null }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' }).listInvoices();
    expect(fetchMock.mock.calls[0][0]).toBe('http://x/v1/invoices');
  });
});
