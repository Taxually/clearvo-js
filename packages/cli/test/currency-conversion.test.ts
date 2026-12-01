// The rate line `clearvo send` prints, and the tax-settings and registration flags for currency conversion.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createProgram, describeConversion } from '../src/program';

const originalFetch = global.fetch;
const originalApiKey = process.env.CLEARVO_API_KEY;
const originalBaseUrl = process.env.CLEARVO_BASE_URL;
let errors: string[];

beforeEach(() => {
  process.env.CLEARVO_API_KEY = 'csk_live_testkey';
  process.env.CLEARVO_BASE_URL = 'http://x/v1';
  errors = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation((m?: unknown) => { errors.push(String(m)); });
});
afterEach(() => {
  global.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.CLEARVO_API_KEY; else process.env.CLEARVO_API_KEY = originalApiKey;
  if (originalBaseUrl === undefined) delete process.env.CLEARVO_BASE_URL; else process.env.CLEARVO_BASE_URL = originalBaseUrl;
  vi.restoreAllMocks();
});

const run = async (args: string[], body: unknown = { ok: true }) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
  global.fetch = fetchMock as unknown as typeof fetch;
  await createProgram().parseAsync(args, { from: 'user' });
  return fetchMock.mock.calls[0] as [string, { method: string; body: string; headers: Record<string, string> }];
};

describe('describeConversion', () => {
  it('shows a rate Clearvo applied, with its publisher and dates', () => {
    expect(describeConversion({ conversion: { taxReportingCurrency: 'RON', exchangeRate: 4.9769, rateOrigin: 'clearvo', rateSource: { code: 'RO_BNR', name: 'National Bank of Romania' }, rateDate: '2026-11-27', requestedDate: '2026-11-28' } }))
      .toMatchInlineSnapshot(`"Rate: 4.9769 to RON, applied by Clearvo from National Bank of Romania (RO_BNR), rate date 2026-11-27 (requested 2026-11-28)."`);
  });

  it('shows a supplied rate', () => {
    expect(describeConversion({ conversion: { taxReportingCurrency: 'HUF', exchangeRate: 385.2, rateOrigin: 'supplied' } })).toMatchInlineSnapshot(`"Rate: 385.2 to HUF, supplied by you."`);
  });

  it('prints nothing without a conversion or a rate', () => {
    expect(describeConversion({})).toBeNull();
    expect(describeConversion({ conversion: { taxReportingCurrency: 'RON' } })).toBeNull();
  });
});

describe('clearvo send', () => {
  it('prints the rate line on stderr after the JSON body', async () => {
    const dir = await import('node:fs').then((fs) => fs.mkdtempSync(`${process.env.TMPDIR ?? '/tmp'}/clearvo-cli-`));
    const file = `${dir}/inv.json`;
    (await import('node:fs')).writeFileSync(file, JSON.stringify({ invoiceNumber: '1' }));
    await run(['send', file], { status: 'COMPLETED', conversion: { taxReportingCurrency: 'RON', exchangeRate: 4.9769, rateOrigin: 'clearvo', rateSource: { code: 'RO_BNR', name: 'National Bank of Romania' }, rateDate: '2026-11-27' } });
    expect(errors).toEqual(['Rate: 4.9769 to RON, applied by Clearvo from National Bank of Romania (RO_BNR), rate date 2026-11-27.']);
  });
});

describe('tax-settings and registrations', () => {
  it('tax-settings set --currency-conversion off patches the mode', async () => {
    const [url, init] = await run(['tax-settings', 'set', '--currency-conversion', 'off']);
    expect(url).toBe('http://x/v1/tax/settings');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ currencyConversion: 'off' });
  });

  it('tax-settings set --currency-conversion default sends null', async () => {
    const [, init] = await run(['tax-settings', 'set', '--currency-conversion', 'default']);
    expect(JSON.parse(init.body)).toEqual({ currencyConversion: null });
  });

  it('tax-settings get reads the settings', async () => {
    const [url, init] = await run(['tax-settings', 'get']);
    expect(url).toBe('http://x/v1/tax/settings');
    expect(init.method).toBe('GET');
  });

  it('registrations update --exchange-rate-source sets and clears the election', async () => {
    const [, set] = await run(['registrations', 'update', 'reg_1', '--exchange-rate-source', 'RO_BNR']);
    expect(JSON.parse(set.body)).toEqual({ exchangeRateSource: 'RO_BNR' });
    const [, clear] = await run(['registrations', 'update', 'reg_1', '--exchange-rate-source', 'none']);
    expect(JSON.parse(clear.body)).toEqual({ exchangeRateSource: null });
  });

  it('registrations add --exchange-rate-source is sent with the registration', async () => {
    const [, init] = await run(['registrations', 'add', '--type', 'VAT', '--number', 'RO123', '--country', 'RO', '--exchange-rate-source', 'RO_BNR']);
    expect(JSON.parse(init.body).exchangeRateSource).toBe('RO_BNR');
  });
});
