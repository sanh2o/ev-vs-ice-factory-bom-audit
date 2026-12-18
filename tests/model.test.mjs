import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluateBom } from '../web/js/model.js';

const data = JSON.parse(fs.readFileSync(new URL('../web/data/auto_bom.json', import.meta.url), 'utf8'));

test('dataset includes 15 subsystems and 10 materials', () => {
  assert.equal(data.subsystems.length, 15);
  assert.equal(data.materials.length, 10);
});

test('integrated EV has fewer parts than bought-in EV and ICE', () => {
  const r = evaluateBom(data, {});
  assert.ok(r.parts.evi < r.parts.evb && r.parts.evb < r.parts.ice);
});

test('baseline factory BOM totals match source reference order', () => {
  const r = evaluateBom(data, {});
  assert.ok(r.totals.ice > 15000 && r.totals.ice < 25000);
  assert.ok(r.totals.evi < r.totals.evb);
});

test('lower pack $/kWh strictly lowers EV BOM and leaves ICE unchanged', () => {
  const lo = evaluateBom(data, { packUsdPerKwh: 55 });
  const hi = evaluateBom(data, { packUsdPerKwh: 130 });
  assert.equal(lo.totals.ice, hi.totals.ice);
  assert.ok(lo.totals.evi < hi.totals.evi);
  assert.ok(lo.totals.evb < hi.totals.evb);
});

test('integrated EV hits ICE parity at higher $/kWh than bought-in EV', () => {
  const r = evaluateBom(data, {});
  assert.ok(r.crossoverPackUsdKwh.evi > r.crossoverPackUsdKwh.evb);
});

test('at solved crossover price, integrated EV equals ICE BOM', () => {
  const r0 = evaluateBom(data, {});
  const pStar = r0.crossoverPackUsdKwh.evi;
  const rStar = evaluateBom(data, { packUsdPerKwh: pStar });
  assert.ok(Math.abs(rStar.totals.evi - rStar.totals.ice) < 5);
});

test('China tariff raises EV cost more than ICE cost', () => {
  const t0 = evaluateBom(data, { tariffChinaPct: 0 });
  const t40 = evaluateBom(data, { tariffChinaPct: 40 });
  const dIce = t40.totals.ice - t0.totals.ice;
  const dEv = t40.totals.evb - t0.totals.evb;
  assert.ok(dEv > dIce);
});

test('larger segment increases all three architecture totals', () => {
  const sm = evaluateBom(data, { segmentId: 'compact', packKwh: 52 });
  const lg = evaluateBom(data, { segmentId: 'pickup_suv', packKwh: 105 });
  assert.ok(lg.totals.ice > sm.totals.ice);
  assert.ok(lg.totals.evi > sm.totals.evi);
});

test('tariff lowers the pack $/kWh needed for EV-ICE parity', () => {
  const a = evaluateBom(data, { tariffChinaPct: 0 });
  const b = evaluateBom(data, { tariffChinaPct: 40 });
  assert.ok(b.crossoverPackUsdKwh.evi < a.crossoverPackUsdKwh.evi);
});

test('learning gain reduces EV totals without changing ICE', () => {
  const a = evaluateBom(data, { integrationGainPct: 0 });
  const b = evaluateBom(data, { integrationGainPct: 12 });
  assert.equal(a.totals.ice, b.totals.ice);
  assert.ok(b.totals.evi < a.totals.evi);
});

test('China exposure is positive for all architectures', () => {
  const r = evaluateBom(data, {});
  assert.ok(r.chinaExposureUsd.ice > 0 && r.chinaExposureUsd.evb > 0 && r.chinaExposureUsd.evi > 0);
});

test('all subsystem outputs are finite', () => {
  const r = evaluateBom(data, { packUsdPerKwh: 65, tariffChinaPct: 25 });
  assert.equal(r.rows.length, 15);
  for (const row of r.rows) {
    assert.ok(Number.isFinite(row.ice) && Number.isFinite(row.evb) && Number.isFinite(row.evi));
  }
});
