const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function helpers(fetch = async () => ({ok: false})) {
  const context = {window: {}, console: {warn() {}}, fetch, AbortSignal};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/scripts/weather-supplements.js'), 'utf8'), context);
  return context.window.BrambleySupplements;
}

test('supplemented month retains provenance without mutating the on-site record', () => {
  const original = [{month: '2026-09', max_c: 30}, {month: '2026-10', max_c: 23}];
  const before = JSON.stringify(original);
  const rows = helpers().monthly(original, {monthly_temperature: [{month: '2026-10', max_c: 24, onsite_days: 15, external_days: 16}]});
  assert.equal(JSON.stringify(original), before);
  assert.equal(rows[0].supplemented, false);
  assert.equal(rows[1].supplemented, true);
  assert.equal(rows[1].external_days, 16);
});

test('failed coverage suppresses fragments even when the old archive calls them complete', () => {
  const original = [{date: '2026-11-22', kwh_m2: 0.132, complete: true}];
  const merged = helpers().solar(original, {solar_daily: [{date: '2026-11-22', kwh_m2: null, complete: false, source: null}]});
  assert.equal(merged[0].kwh_m2, null);
  assert.equal(merged[0].complete, false);
  assert.equal(original[0].kwh_m2, 0.132);
});

test('regional energy is tagged while historical station energy retains its identity', () => {
  const rows = helpers().solar([{date: '2026-09-29', kwh_m2: 1.78, complete: true}], {solar_daily: [{date: '2026-10-01', kwh_m2: 2.34, source: 'bkbw1', complete: true}]});
  assert.equal(rows[0].source, 'brambley');
  assert.equal(rows[1].source, 'bkbw1');
});

test('calendar axis preserves missing dates across the autumn clock change', () => {
  const rows = helpers().calendar([{date: '2026-10-31', kwh_m2: 1}, {date: '2026-11-02', kwh_m2: 2}]);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].date, '2026-11-01');
  assert.equal(rows[1].kwh_m2, null);
});

test('a missing optional archive falls back without rejecting the page load', async () => {
  assert.equal(await helpers().load('https://example.invalid/'), null);
});

test('an incompatible archive cannot be mistaken for valid source data', async () => {
  const api = helpers(async () => ({ok: true, json: async () => ({schema_version: 2, daily: [], solar_daily: [], monthly_temperature: []})}));
  assert.equal(await api.load('https://example.invalid/'), null);
});
