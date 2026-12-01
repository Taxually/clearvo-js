// Tax settings currencyConversion and registration exchangeRateSource over HTTP.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client';

describe('currency conversion client calls', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  const call = async (fn: (c: ClearvoClient) => Promise<unknown>, body: unknown = { ok: true }) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
    global.fetch = fetchMock as unknown as typeof fetch;
    const out = await fn(new ClearvoClient({ apiKey: 'csk_test_x', baseUrl: 'http://x/v1' }));
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; body?: string }];
    return { out, url, init };
  };

  it('reads the currencyConversion setting', async () => {
    const { out, url, init } = await call((c) => c.getTaxSettings(), { ok: true, settings: { currencyConversion: 'automatic' } });
    expect(url).toBe('http://x/v1/tax/settings');
    expect(init.method).toBe('GET');
    expect((out as { settings: { currencyConversion: string } }).settings.currencyConversion).toBe('automatic');
  });

  it('writes the mode, and null to restore the default', async () => {
    const off = await call((c) => c.updateTaxSettings({ currencyConversion: 'off' }));
    expect(off.init.method).toBe('PATCH');
    expect(JSON.parse(off.init.body as string)).toEqual({ currencyConversion: 'off' });
    const restore = await call((c) => c.updateTaxSettings({ currencyConversion: null }));
    expect(JSON.parse(restore.init.body as string)).toEqual({ currencyConversion: null });
  });

  it('sends the elected exchange-rate source when adding and updating a registration', async () => {
    const add = await call((c) => c.addRegistration({ type: 'VAT', country: 'RO', taxNumber: 'RO123', exchangeRateSource: 'RO_BNR' }));
    expect(JSON.parse(add.init.body as string).exchangeRateSource).toBe('RO_BNR');
    const clear = await call((c) => c.updateRegistration('reg_1', { exchangeRateSource: null }));
    expect(clear.url).toBe('http://x/v1/tax/registrations/reg_1');
    expect(JSON.parse(clear.init.body as string)).toEqual({ exchangeRateSource: null });
  });

  it('returns the permitted sources with the requirements', async () => {
    const { out } = await call((c) => c.getRequirements('RO'), { country: 'RO', currencyConversion: { permittedSources: [{ code: 'RO_BNR', name: 'National Bank of Romania' }], defaultSource: { code: 'RO_BNR', name: 'National Bank of Romania' } } });
    expect((out as { currencyConversion: { permittedSources: unknown[] } }).currencyConversion.permittedSources).toHaveLength(1);
  });
});
