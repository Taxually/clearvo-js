#!/usr/bin/env node
'use strict';

// Parity check for the confirm_reporting_batch_correction tool against a local mock API:
//  1. the tool is listed with id + snapshotVersion required, dryRun and entityId optional;
//  2. a call posts { snapshotVersion } to /reporting-batches/{id}/confirm-correction (id URL-encoded), with the entity header and no entityId in the body;
//  3. dryRun is forwarded only when true;
//  4. it is annotated as a destructive, non-idempotent write (it approves a correction to a tax authority);
//  5. list_reporting_batches tells the reader about submissionNote, canConfirm and this tool.
//
// Usage: npm run build && node scripts/verify-reporting-batch-correction.js

const fs = require('fs');
const path = require('path');
const http = require('http');
const readline = require('readline');
const { spawn } = require('child_process');

const SERVER = path.join(__dirname, '..', 'dist', 'index.js');
if (!fs.existsSync(SERVER)) {
  console.error('Missing dist/index.js — run "npm run build" first.');
  process.exit(1);
}

const seen = [];
const api = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    seen.push({ method: req.method, url: req.url, entity: req.headers['x-entity-id'], body });
    res.setHeader('Content-Type', 'application/json');
    res.end('{}');
  });
});

function fail(msg) { console.error('FAIL: ' + msg); process.exit(1); }

api.listen(0, '127.0.0.1', async () => {
  const baseUrl = `http://127.0.0.1:${api.address().port}/v1`;
  const child = spawn('node', [SERVER], {
    env: { ...process.env, CLEARVO_API_KEY: 'csk_test_batchcorrection', CLEARVO_BASE_URL: baseUrl },
  });
  child.stderr.on('data', () => {});
  const pending = new Map();
  readline.createInterface({ input: child.stdout }).on('line', line => {
    try { const m = JSON.parse(line); pending.get(m.id)?.(m); pending.delete(m.id); } catch { /* ignore */ }
  });
  let n = 0;
  const call = (method, params) => new Promise(resolve => {
    const id = ++n;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  setTimeout(() => fail('timed out'), 15000).unref();

  await call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'verify', version: '0' } });
  const { result } = await call('tools/list', {});
  const byName = Object.fromEntries(result.tools.map(t => [t.name, t]));
  const tool = byName.confirm_reporting_batch_correction;
  if (!tool) fail('confirm_reporting_batch_correction is not listed');
  const props = tool.inputSchema.properties ?? {};
  for (const p of ['id', 'snapshotVersion', 'dryRun', 'entityId']) if (!(p in props)) fail(`missing property ${p}`);
  if (JSON.stringify([...tool.inputSchema.required].sort()) !== JSON.stringify(['id', 'snapshotVersion'])) fail('required must be id and snapshotVersion');
  if (props.snapshotVersion.type !== 'integer') fail('snapshotVersion must be an integer');

  const a = tool.annotations ?? {};
  if (a.readOnlyHint !== false || a.destructiveHint !== true || a.idempotentHint !== false) fail(`annotations wrong: ${JSON.stringify(a)}`);

  const text = byName.list_reporting_batches.description;
  for (const word of ['submissionNote', 'canConfirm', 'confirm_reporting_batch_correction']) if (!text.includes(word)) fail(`list_reporting_batches description lacks ${word}`);

  await call('tools/call', { name: 'confirm_reporting_batch_correction', arguments: { id: 'b/1', snapshotVersion: 7, entityId: 'ent_1' } });
  const live = seen.pop();
  if (live.method !== 'POST' || live.url !== '/v1/reporting-batches/b%2F1/confirm-correction') fail(`wrong request: ${live.method} ${live.url}`);
  if (JSON.stringify(JSON.parse(live.body)) !== JSON.stringify({ snapshotVersion: 7 })) fail(`wrong body: ${live.body}`);
  if (live.entity !== 'ent_1') fail(`entity header not sent: ${live.entity}`);

  await call('tools/call', { name: 'confirm_reporting_batch_correction', arguments: { id: 'b1', snapshotVersion: 0, dryRun: true } });
  const dry = seen.pop();
  if (JSON.stringify(JSON.parse(dry.body)) !== JSON.stringify({ snapshotVersion: 0, dryRun: true })) fail(`dryRun not forwarded: ${dry.body}`);

  console.log('OK: confirm_reporting_batch_correction is listed, annotated, and posts snapshotVersion (and dryRun) to the confirm-correction route.');
  child.kill();
  api.close();
  process.exit(0);
});
