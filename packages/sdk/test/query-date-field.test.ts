// ClearvoClient.queryData(): optional dateField selects the field from/to apply to.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client';

describe('ClearvoClient.queryData dateField', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('forwards dateField with from/to in the POST body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, rows: [], hasMore: false, nextCursor: null, asOf: 'x' }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    const client = new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' });
    await client.queryData({ dataset: 'einvoicing_records', from: '2026-01-01', to: '2026-01-31', dateField: 'transactionDate' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://x/v1/query');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ dataset: 'einvoicing_records', from: '2026-01-01', to: '2026-01-31', dateField: 'transactionDate' });
  });
});
