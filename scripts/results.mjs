import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateBom } from '../web/js/model.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'web/data/auto_bom.json'), 'utf8'));
const res = evaluateBom(data, {});

const lines = ['id,name,ice_usd,ev_bought_usd,ev_integrated_usd,evi_minus_ice_usd'];
const md = [
  '# EV vs. ICE Factory BOM Audit — Headline Results',
  '',
  `- Petrol factory BOM (crossover): **$${res.totals.ice.toFixed(0)}** (${res.parts.ice.toLocaleString('en-US')} parts)`,
  `- Bought-in EV factory BOM: **$${res.totals.evb.toFixed(0)}** (${res.parts.evb.toLocaleString('en-US')} parts)`,
  `- Integrated EV factory BOM: **$${res.totals.evi.toFixed(0)}** (${res.parts.evi.toLocaleString('en-US')} parts)`,
  `- Integrated EV parity pack cost: **$${res.crossoverPackUsdKwh.evi.toFixed(1)}/kWh** (bought-in: **$${res.crossoverPackUsdKwh.evb.toFixed(1)}/kWh**)`,
  '',
  '| Subsystem | ICE | EV bought-in | EV integrated | Int. EV − ICE |',
  '|---|---:|---:|---:|---:|',
];

for (const r of res.rows) {
  lines.push([r.id, `"${r.name}"`, r.ice.toFixed(0), r.evb.toFixed(0), r.evi.toFixed(0), r.deltaEviVsIce.toFixed(0)].join(','));
  md.push(`| ${r.name} | $${r.ice.toFixed(0)} | $${r.evb.toFixed(0)} | $${r.evi.toFixed(0)} | ${r.deltaEviVsIce >= 0 ? '+' : ''}$${r.deltaEviVsIce.toFixed(0)} |`);
}

fs.mkdirSync(path.join(root, 'results'), { recursive: true });
fs.writeFileSync(path.join(root, 'results/results.csv'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(root, 'results/RESULTS.md'), md.join('\n') + '\n');
console.log(`Wrote ${res.rows.length} rows to results/results.csv and results/RESULTS.md`);
