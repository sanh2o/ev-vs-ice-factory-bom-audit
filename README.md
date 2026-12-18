# EV vs. ICE Factory BOM Audit

Subsystem-level automotive factory bill-of-materials study extracted from **ManufacturingAtlas**, comparing a petrol car (many suppliers), a bought-in EV, and a vertically integrated EV across 15 subsystems and 10 refined material classes.

**Live app:** https://sanh2o.github.io/ev-vs-ice-factory-bom-audit/

## Headline Numbers (Mid-size Crossover, 72 kWh @ $87/kWh)
- **Petrol (ICE):** $19,450 factory gate (30,050 parts)
- **EV bought-in:** $24,300 factory gate (25,700 parts)
- **EV integrated:** $20,350 factory gate (18,650 parts)
- Interactive parity solver for pack $/kWh, segment scale, vertical-integration learning, and China-material tariff shocks.

## Run Locally
```bash
node --test tests/model.test.mjs
node scripts/results.mjs
python3 scripts/qa_domain.py
```

## License
MIT (see `LICENSE`).
