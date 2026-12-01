// `clearvo query run --date-field`: forwards dateField in POST /v1/query.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createProgram } from '../src/program';

const originalFetch = global.fetch;
const originalApiKey = process.env.CLEARVO_API_KEY;
const originalBaseUrl = process.env.CLEARVO_BASE_URL;

beforeEach(() => {
  process.env.CLEARVO_API_KEY = 'csk_live_testkey';
  process.env.CLEARVO_BASE_URL = 'http://x/v1';
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  global.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.CLEARVO_API_KEY; else process.env.CLEARVO_API_KEY = originalApiKey;
  if (originalBaseUrl === undefined) delete process.env.CLEARVO_BASE_URL; else process.env.CLEARVO_BASE_URL = originalBaseUrl;
  vi.restoreAllMocks();
});

describe('query run --date-field', () => {
  it('sends dateField, and omits it when not given', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await createProgram().parseAsync(['query', 'run', '--dataset', 'einvoicing_records', '--from', '2026-01-01', '--to', '2026-01-31', '--date-field', 'transactionDate'], { from: 'user' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ from: '2026-01-01', to: '2026-01-31', dateField: 'transactionDate' });
    await createProgram().parseAsync(['query', 'run', '--dataset', 'einvoicing_records'], { from: 'user' });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty('dateField');
  });
});
