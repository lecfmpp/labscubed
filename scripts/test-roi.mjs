// Replays Guyth's ROI spreadsheet against src/lib/roi.ts. The first two cases
// are the sheet's own columns (values as the sheet computes them); the third is
// an extra input set whose expected values were computed from the sheet's
// formulas independently. Run: node scripts/test-roi.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const src = readFileSync(fileURLToPath(new URL('../src/lib/roi.ts', import.meta.url)), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { computeRoi, PAGE_DEFAULTS } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

// The sheet's two columns, verbatim (prices included). Kept here, not in src/lib/roi.ts,
// so the prices never ship to the browser.
const SHEET_DEFAULTS = {
  replace: { ...PAGE_DEFAULTS.replace, technicianCost: 70000, machinePrice: 129000, manualMachinePrice: 0 },
  new: { ...PAGE_DEFAULTS.new, technicianCost: 70000, machinePrice: 89000, manualMachinePrice: 60000 },
};
const cents = (n) => Math.round(n * 100) / 100;
const cases = [
  { name: 'Sheet column B (replacing existing machine)', input: SHEET_DEFAULTS.replace,
    expect: { manualCostAnnual: 116666.67, savingsAnnual: 106944.44, hoursSavedDaily: 12.22, paybackMonths: 14.47 } },
  { name: 'Sheet column G (buying a new machine)', input: SHEET_DEFAULTS.new,
    expect: { manualCostAnnual: 72916.67, savingsAnnual: 68055.56, hoursSavedDaily: 7.78, paybackMonths: 5.11 } },
  { name: 'Extra set: 60/day, 6 min, 30 s, $85k, $129k replace', input: { scenario: 'replace', technicianCost: 85000, manualMinPerSample: 6, autoSecPerSample: 30, samplesPerDay: 60, machinePrice: 129000, manualMachinePrice: 0 },
    // B12 = 6, B13 = 63750, B14 = 0.5, B17 = 63750 − 5312.5 = 58437.5, B18 = 5.5, B19 = 129000/58437.5*12 = 26.49
    expect: { manualCostAnnual: 63750, savingsAnnual: 58437.5, hoursSavedDaily: 5.5, paybackMonths: 26.49 } },
];
let fail = 0;
for (const c of cases) {
  const r = computeRoi(c.input);
  for (const [k, v] of Object.entries(c.expect)) {
    const got = cents(r[k]);
    const ok = got === v;
    if (!ok) fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name} · ${k}: ${got} (sheet ${v})`);
  }
}
if (fail) { console.error(`${fail} mismatch(es)`); process.exit(1); }
console.log('All ROI figures match the spreadsheet to the cent.');
