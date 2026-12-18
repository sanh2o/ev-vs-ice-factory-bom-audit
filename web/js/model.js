// Pure ES module: EV vs. ICE Factory BOM Audit (zero DOM dependencies)

const BATT_ID = 'battery';

export function defaults() {
  return {
    segmentId: 'crossover',
    packUsdPerKwh: 87,         // baseline ~86.8 $/kWh @ 72 kWh
    packKwh: 72,
    tariffChinaPct: 0,         // extra tariff on China-dominated materials/subsystems
    integrationGainPct: 0,     // additional vertical-integration / learning-curve cost drop on EVs
    volumeMult: 1.0,           // scale factor (0.85 high volume, 1.15 low volume)
  };
}

function getMatExposure(sub, archIdx, matsById) {
  const map = (sub.materials_by_arch && archIdx === 2 && sub.materials_by_arch.evi)
    ? sub.materials_by_arch.evi
    : (sub.materials || {});
  let chinaShare = 0;
  let taiwanShare = 0;
  for (const [mId, w] of Object.entries(map)) {
    const m = matsById[mId];
    if (!m) continue;
    if (m.top_country === 'China') chinaShare += w * (m.top_share_pct / 100);
    if (m.top_country === 'Taiwan') taiwanShare += w * (m.top_share_pct / 100);
  }
  return { chinaShare, taiwanShare };
}

export function evaluateBom(data, rawParams = {}) {
  const d = defaults();
  const segId = rawParams.segmentId !== undefined ? rawParams.segmentId : d.segmentId;
  const seg = data.segments.find((s) => s.id === segId) || data.segments[1];
  const packUsdPerKwh = rawParams.packUsdPerKwh !== undefined ? Math.max(30, +rawParams.packUsdPerKwh) : d.packUsdPerKwh;
  const packKwh = rawParams.packKwh !== undefined ? Math.max(20, +rawParams.packKwh) : seg.default_kwh;
  const tariffChinaPct = rawParams.tariffChinaPct !== undefined ? Math.max(0, +rawParams.tariffChinaPct) : d.tariffChinaPct;
  const integrationGainPct = rawParams.integrationGainPct !== undefined ? Math.max(-10, Math.min(25, +rawParams.integrationGainPct)) : d.integrationGainPct;
  const volumeMult = rawParams.volumeMult !== undefined ? Math.max(0.75, Math.min(1.35, +rawParams.volumeMult)) : d.volumeMult;

  const matsById = Object.fromEntries(data.materials.map((m) => [m.id, m]));
  const battSub = data.subsystems.find((s) => s.id === BATT_ID);
  const refEvbBatt = battSub ? battSub.cost_usd[1] : 6250;
  const eviBattRatio = battSub ? (battSub.cost_usd[2] / Math.max(1, refEvbBatt)) : 0.78;

  const rows = [];
  const totals = [0, 0, 0];
  const parts = [0, 0, 0];
  const chinaExposureUsd = [0, 0, 0];

  for (const s of data.subsystems) {
    const isBatt = s.id === BATT_ID;
    const isIcePt = s.id === 'engine' || s.id === 'trans' || s.id === 'exhaust' || s.id === 'fuel';
    const baseScale = isIcePt ? seg.ice_powertrain_mult : seg.non_batt_mult;
    const learnEv = 1 - integrationGainPct / 100;

    const costs = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      let c;
      if (isBatt) {
        c = i === 0 ? 0 : packKwh * packUsdPerKwh * (i === 2 ? eviBattRatio : 1.0);
      } else {
        c = s.cost_usd[i] * baseScale * (i > 0 ? learnEv : 1.0);
      }
      c *= volumeMult;
      const exp = getMatExposure(s, i, matsById);
      const chUsd = c * s.material_share * exp.chinaShare;
      chinaExposureUsd[i] += chUsd;
      // Tariff applies to China-dominant material cost share
      c += chUsd * (tariffChinaPct / 100);
      costs[i] = c;
      totals[i] += c;
      parts[i] += s.parts[i];
    }

    rows.push({
      id: s.id,
      name: s.name,
      short: s.short,
      fate: s.fate,
      ice: costs[0],
      evb: costs[1],
      evi: costs[2],
      deltaEviVsIce: costs[2] - costs[0],
      deltaEvbVsIce: costs[1] - costs[0],
    });
  }

  // Exact pack $/kWh crossover where EV integrated (and bought-in) equals ICE factory BOM
  // Solve linearly at current tariff/integration/volume settings by evaluating at two pack prices
  const evalAt = (p) => {
    const evbTotal = totals[1] - rows.find((r) => r.id === BATT_ID).evb
      + packKwh * p * volumeMult * (1 + (battSub.material_share * getMatExposure(battSub, 1, matsById).chinaShare) * (tariffChinaPct / 100));
    const eviTotal = totals[2] - rows.find((r) => r.id === BATT_ID).evi
      + packKwh * p * eviBattRatio * volumeMult * (1 + (battSub.material_share * getMatExposure(battSub, 2, matsById).chinaShare) * (tariffChinaPct / 100));
    return { evbTotal, eviTotal };
  };
  const e0 = evalAt(0);
  const e1 = evalAt(100);
  const slopeEvb = (e1.evbTotal - e0.evbTotal) / 100;
  const slopeEvi = (e1.eviTotal - e0.eviTotal) / 100;
  const crossoverEvb = slopeEvb > 0 ? Math.max(0, (totals[0] - e0.evbTotal) / slopeEvb) : null;
  const crossoverEvi = slopeEvi > 0 ? Math.max(0, (totals[0] - e0.eviTotal) / slopeEvi) : null;

  return {
    segment: seg,
    packKwh,
    packUsdPerKwh,
    tariffChinaPct,
    totals: { ice: totals[0], evb: totals[1], evi: totals[2] },
    parts: { ice: parts[0], evb: parts[1], evi: parts[2] },
    deltaEviVsIce: totals[2] - totals[0],
    deltaEvbVsIce: totals[1] - totals[0],
    chinaExposureUsd: { ice: chinaExposureUsd[0], evb: chinaExposureUsd[1], evi: chinaExposureUsd[2] },
    crossoverPackUsdKwh: { evb: crossoverEvb, evi: crossoverEvi },
    rows,
  };
}
