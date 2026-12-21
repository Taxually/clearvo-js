import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client.js';
import type { ReportingBatchDetail, ReportingObligation } from '../src/index.js';

describe('France e-reporting rounding adjustment', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  it('PATCHes reconcileBaseToVatReturn with the regime fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, entityId: 'e', obligations: { fr_ereporting: true } }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' }).updateReportingObligations({
      obligations: { fr_ereporting: { enabled: true, effectiveFrom: '2026-01-01', vatRegime: 'reel_normal_mensuel', reconcileBaseToVatReturn: true } },
    });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('http://x/v1/tax/reporting-obligations');
    expect(opts.method).toBe('PATCH');
    expect(JSON.parse(opts.body).obligations.fr_ereporting.reconcileBaseToVatReturn).toBe(true);
  });

  it('types the read side: obligation flag and batch rounding block', () => {
    const o = { reconcileBaseToVatReturn: null } as Pick<ReportingObligation, 'reconcileBaseToVatReturn'>;
    expect(o.reconcileBaseToVatReturn).toBeNull();
    const agg: NonNullable<ReportingBatchDetail['aggregate']> = {
      rounding: { byCurrency: [{ currency: 'EUR', totalAdjustment: 0.02, daysAdjusted: 1 }] },
      byCurrency: [], byRateAndType: [],
      drilldown: { b2cAggregates: [{ date: '2026-12-01', currency: 'EUR', taxRate: 20, frTransactionType: 'TPS1', typeLabel: 'x', taxableBase: 100.02, taxAmount: 20, sentTaxableBase: 100, roundingAdjustment: 0.02 }], crossBorderInvoices: [] },
    };
    expect(agg.drilldown.b2cAggregates[0].roundingAdjustment).toBe(0.02);
  });
});
