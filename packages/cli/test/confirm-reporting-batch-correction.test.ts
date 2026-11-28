// `clearvo confirm-reporting-batch-correction <id>`: POST /v1/reporting-batches/{id}/confirm-correction.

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

describe('confirm-reporting-batch-correction', () => {
  it('posts the snapshot version, then dryRun with the entity header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await createProgram().parseAsync(['confirm-reporting-batch-correction', 'b/1', '--snapshot-version', '3'], { from: 'user' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://x/v1/reporting-batches/b%2F1/confirm-correction');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ snapshotVersion: 3 });

    await createProgram().parseAsync(['confirm-reporting-batch-correction', 'b2', '--snapshot-version', '0', '--dry-run', '--entity', 'ent_1'], { from: 'user' });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ snapshotVersion: 0, dryRun: true });
    expect(fetchMock.mock.calls[1][1].headers['x-entity-id']).toBe('ent_1');
  });

  it('refuses a non-numeric snapshot version without calling the API', async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const exit = vi.spyOn(process, 'exit').mockImplementation(((c?: number): never => { throw new Error(`exit ${c}`); }) as never);
    await expect(createProgram().parseAsync(['confirm-reporting-batch-correction', 'b', '--snapshot-version', 'x'], { from: 'user' })).rejects.toThrow('exit 1');
    expect(exit).toHaveBeenCalledWith(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('exits non-zero on a 409 BATCH_STALE', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: 'BATCH_STALE', error: 'stale', currentSnapshotVersion: 4 }) }) as unknown as typeof fetch;
    const exit = vi.spyOn(process, 'exit').mockImplementation(((c?: number): never => { throw new Error(`exit ${c}`); }) as never);
    await expect(createProgram().parseAsync(['confirm-reporting-batch-correction', 'b', '--snapshot-version', '1'], { from: 'user' })).rejects.toThrow('exit 1');
    expect(exit).toHaveBeenCalledWith(1);
  });
});
