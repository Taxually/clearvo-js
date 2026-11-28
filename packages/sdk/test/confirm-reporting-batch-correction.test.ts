// Coverage for ClearvoClient.confirmReportingBatchCorrection(): POST /v1/reporting-batches/{id}/confirm-correction.

import { describe, it, expect, afterEach, vi } from 'vitest';
import { ClearvoClient } from '../src/client';
import { ClearvoError } from '../src/types';

describe('confirmReportingBatchCorrection', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });
  const client = () => new ClearvoClient({ apiKey: 'csk_live_x', baseUrl: 'http://x/v1' });

  it('posts the snapshotVersion to the id-encoded path and returns the approval', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, batch: { id: 'b/1', snapshotVersion: 4, correctionApproved: true } }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    const res = await client().confirmReportingBatchCorrection('b/1', { snapshotVersion: 4 });
    expect(fetchMock.mock.calls[0][0]).toBe('http://x/v1/reporting-batches/b%2F1/confirm-correction');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ snapshotVersion: 4 });
    expect(res.batch.correctionApproved).toBe(true);
  });

  it('sends dryRun and the entity header, and resolves with wouldApprove', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true, dryRun: true, operation: 'reporting_batch.confirm_correction', wouldApprove: { batchId: 'b', snapshotVersion: 2 } }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    const res = await client().confirmReportingBatchCorrection('b', { snapshotVersion: 2 }, { dryRun: true, entityId: 'ent_1' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ snapshotVersion: 2, dryRun: true });
    expect(fetchMock.mock.calls[0][1].headers['x-entity-id']).toBe('ent_1');
    expect(res.wouldApprove).toEqual({ batchId: 'b', snapshotVersion: 2 });
  });

  it.each(['BATCH_STALE', 'NOT_CORRECTION_READY'])('throws ClearvoError on a 409 %s', async code => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: 'no', code, currentSnapshotVersion: 5 }) }) as unknown as typeof fetch;
    await expect(client().confirmReportingBatchCorrection('b', { snapshotVersion: 1 })).rejects.toBeInstanceOf(ClearvoError);
  });
});
