import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createProgram } from '../src/program.js';

describe('clearvo invoices list --direction / --received-after', () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    process.env.CLEARVO_API_KEY = 'csk_live_testkey';
    process.env.CLEARVO_BASE_URL = 'http://x/v1';
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { global.fetch = originalFetch; vi.restoreAllMocks(); });

  it('passes direction, receivedAfter and after_id as query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ invoices: [], total: 0, nextCursor: null, prevCursor: null }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await createProgram().parseAsync(['invoices', 'list', '--direction', 'inbound', '--received-after', '2026-12-01T00:00:00.000Z', '--after-id', 'inv-9'], { from: 'user' });
    const u = new URL(fetchMock.mock.calls[0][0] as string);
    expect(u.searchParams.get('direction')).toBe('inbound');
    expect(u.searchParams.get('receivedAfter')).toBe('2026-12-01T00:00:00.000Z');
    expect(u.searchParams.get('after_id')).toBe('inv-9');
  });

  it('no longer registers fr/br inbound poll commands', () => {
    const p = createProgram();
    for (const ns of ['fr', 'br']) {
      const c = p.commands.find((x) => x.name() === ns)!;
      expect(c.commands.find((x) => x.name() === 'inbound')).toBeUndefined();
    }
  });
});
