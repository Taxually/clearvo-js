#!/usr/bin/env node
'use strict';

// The exchange-rate conversion contract on the MCP tools (BE-5): asserts tools/list lists the read-only `conversion` block on the
// invoice tools, the `currencyConversion` setting on get_tax_settings / update_tax_settings, the `exchangeRateSource` election on
// add_registration / update_registration, and the permitted sources on get_requirements. Spawns the built server like
// scripts/verify-supplier-tools.js.
//
// Usage: npm run build && node scripts/verify-currency-conversion-tools.js

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SERVER = path.join(ROOT, 'dist', 'index.js');

if (!fs.existsSync(SERVER)) {
  console.error(`Missing ${path.relative(ROOT, SERVER)} — run "npm run build" first.`);
  process.exit(1);
}

const child = spawn('node', [SERVER], { cwd: path.dirname(SERVER), env: { ...process.env, CLEARVO_API_KEY: 'csk_test_verifyconversiontools' } });
child.stderr.on('data', () => {});

const pending = new Map();
function call(id, method, params) {
  return new Promise((resolve) => {
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  pending.get(msg.id)?.(msg);
  pending.delete(msg.id);
});
const timeout = setTimeout(() => fail('Timed out waiting for a tools/list response'), 5000);

function fail(message) {
  console.error(message);
  child.kill();
  process.exit(1);
}

(async () => {
  await call(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'verify-currency-conversion-tools', version: '0' } });
  const response = await call(2, 'tools/list', {});
  clearTimeout(timeout);
  const byName = new Map((response.result?.tools ?? []).map((t) => [t.name, t]));
  const text = (name) => {
    const tool = byName.get(name);
    if (!tool) fail(`${name} is missing from tools/list`);
    return JSON.stringify(tool.inputSchema ?? {}) + (tool.description ?? '');
  };

  for (const name of ['submit_invoice', 'list_invoices', 'get_invoice', 'submit_invoices_bulk']) {
    const t = text(name);
    if (!t.includes('conversion') || !t.includes('rateOrigin') || !t.includes('rateSource') || !t.includes('convertedAmounts')) fail(`${name} does not describe the conversion block (rateOrigin, rateSource, convertedAmounts)`);
  }
  const submit = text('submit_invoice');
  if (/never fetches or computes an exchange rate/.test(submit)) fail('submit_invoice still says Clearvo never fetches an exchange rate');
  if (!submit.includes('MISSING_EXCHANGE_RATE_REQUIRED') || !submit.includes('Hungary, Malaysia, Romania')) fail('submit_invoice does not name the countries that stop on a missing rate');

  const get = byName.get('get_tax_settings');
  if (!get || !get.description.includes('currencyConversion')) fail('get_tax_settings does not mention currencyConversion');
  const update = byName.get('update_tax_settings');
  const prop = update?.inputSchema?.properties?.currencyConversion;
  if (!prop) fail('update_tax_settings.inputSchema is missing currencyConversion');
  const modes = (prop.enum ?? []).filter((m) => m !== null).sort().join(',');
  if (modes !== 'automatic,off,supplied-rate-required') fail(`update_tax_settings.currencyConversion enum is ${modes}`);
  if (!prop.enum.includes(null)) fail('update_tax_settings.currencyConversion cannot be set back to null (the default)');

  if (!byName.get('add_registration')?.inputSchema?.properties?.exchangeRateSource) fail('add_registration.inputSchema is missing exchangeRateSource');
  const upd = byName.get('update_registration')?.inputSchema?.properties?.exchangeRateSource;
  if (!upd) fail('update_registration.inputSchema is missing exchangeRateSource');
  if (!JSON.stringify(upd.type).includes('null')) fail('update_registration.exchangeRateSource cannot be cleared with null');
  const reqs = byName.get('get_requirements');
  if (!reqs || !reqs.description.includes('currencyConversion') || !reqs.description.includes('permittedSources')) fail('get_requirements does not describe currencyConversion.permittedSources');

  console.log('OK — the invoice tools describe conversion; the tax-settings tools carry currencyConversion; the registration tools carry exchangeRateSource; get_requirements lists permittedSources.');
  child.kill();
  process.exit(0);
})();
