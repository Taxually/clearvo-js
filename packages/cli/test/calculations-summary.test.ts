// `clearvo calculations summary --month` calls the summary endpoint; table by default, raw JSON with --json.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createProgram } from '../src/program';

const originalFetch = global.fetch;
let logs: string[];
beforeEach(() => {
  process.env.CLEARVO_API_KEY = 'csk_live_testkey';
  process.env.CLEARVO_BASE_URL = 'http://x/v1';
  logs = [];
  vi.spyOn(console, 'log').mockImplementation((s: unknown) => { logs.push(String(s)); });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { global.fetch = originalFetch; vi.restoreAllMocks(); });

const body = {
  month: '2026-11', from: '2026-11-01', to: '2026-12-01',
  rows: [{ country: 'US', countryName: 'United States', region: 'CA', regionName: 'California', currency: 'USD', count: 3, totalAmount: 100, totalTax: 7.25, totalGross: 107.25 }],
  totals: [{ currency: 'USD', count: 3, totalAmount: 100, totalTax: 7.25, totalGross: 107.25 }],
};
function mockFetch() {
  const m = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
  global.fetch = m as unknown as typeof fetch;
  return m;
}
const run = (args: string[]) => createProgram().parseAsync(['calculations', 'summary', ...args], { from: 'user' });

describe('calculations summary', () => {
  it('prints a table by default', async () => {
    const m = mockFetch();
    await run(['--month', '2026-11']);
    expect(m.mock.calls[0][0]).toBe('http://x/v1/tax/calculations/summary?month=2026-11');
    expect(logs[0]).toContain('US-CA California');
    expect(logs[0]).toContain('TOTAL');
    expect(logs[0]).toContain('107.25');
  });

  it('prints raw JSON with --json', async () => {
    mockFetch();
    await run(['--month', '2026-11', '--json']);
    expect(JSON.parse(logs[0]).totals[0].totalTax).toBe(7.25);
  });
});
