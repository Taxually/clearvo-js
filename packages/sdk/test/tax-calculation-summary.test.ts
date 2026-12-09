import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client.js';

describe('ClearvoClient.getTaxCalculationSummary', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it('GETs /tax/calculations/summary with the month', async () => {
    const body = { month: '2026-11', from: '2026-11-01', to: '2026-12-01', rows: [], totals: [] };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
    global.fetch = fetchMock as unknown as typeof fetch;
    const out = await new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' }).getTaxCalculationSummary('2026-11');
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('http://x/v1/tax/calculations/summary?month=2026-11');
    expect(opts.method).toBe('GET');
    expect(out.month).toBe('2026-11');
  });
});
