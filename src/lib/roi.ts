/* Automation ROI model — a line-by-line port of Guyth's "ROI calculator"
   spreadsheet (Google Drive, "Copy of ROI calculator.xlsx", Sheet1). Every
   formula below names the cell it comes from so the two can be checked against
   each other. scripts/test-roi.mjs replays the sheet's own two scenarios and
   asserts the outputs match it to the cent.

   Sheet logic (both columns share it):
     B12 manual hours daily      = (manual min/sample × samples daily) / 60
     B13 cost to test annually   = B12 / 8 × technician cost      (8 h = 1 FTE day)
     B14 automated hours daily   = (auto s/sample / 60 × samples daily) / 60
     B17 savings per year        = B13 − (B14 / 8 × technician cost)
     B18 time saved daily        = B12 − B14
     B19 payback (months)        = investment / B17 × 12
     G19 (buying new)            = (LabsCubed price − manual machine price) / G17 × 12

   Everything past `paybackMonths` (the 5-year cash curve, FTE equivalents) is derived from the same sheet quantities only: no new
   assumptions are introduced. */

export type Scenario = 'replace' | 'new';

export interface RoiInputs {
  scenario: Scenario;
  /** Fully loaded technician cost per year (salary + overhead), USD. Sheet B5/G5. */
  technicianCost: number;
  /** Hands-on manual time per tensile or tear specimen, minutes. Sheet B6/G6. */
  manualMinPerSample: number;
  /** Operator time per specimen with the automated system, seconds. Sheet B7/G7. */
  autoSecPerSample: number;
  /** Specimens tested per day. Sheet B8/G8. */
  samplesPerDay: number;
  /** Automated system investment, USD. Sheet B9/G9. */
  machinePrice: number;
  /** Price of the manual frame you would otherwise buy (scenario 'new' only). Sheet G10. */
  manualMachinePrice: number;
}

export interface RoiResult {
  manualHoursDaily: number;      // B12
  manualCostAnnual: number;      // B13
  autoHoursDaily: number;        // B14
  autoCostAnnual: number;        // B14 / 8 × B5 (inside B17)
  savingsAnnual: number;         // B17
  hoursSavedDaily: number;       // B18
  netInvestment: number;         // B9, or G9 − G10
  paybackMonths: number;         // B19 / G19 (Infinity when there is nothing to save)
  fteFreed: number;              // B18 / 8 — technician-days freed every day
  fiveYear: { month: number; cumulative: number }[];
}

/** Hours in one technician day. The sheet divides by 8 everywhere. */
export const HOURS_PER_FTE_DAY = 8;

/** The sheet's own inputs without its prices. LabsCubed does not publish prices (they
    vary with configuration) and the page asks for none. The calculator replaces
    technicianCost with the estimate for the visitor's country (src/lib/techCost.ts);
    the $70,000 here is the sheet's figure, used for the worked example on the page.
    'replace' = automate the whole lab (4 min, 200/day); 'new' = replace ageing frames
    (5 min, 100/day). The sheet's columns, prices included, are kept only in
    scripts/test-roi.mjs, never in code shipped to the browser. */
export const PAGE_DEFAULTS: Record<Scenario, RoiInputs> = {
  replace: { scenario: 'replace', technicianCost: 70000, manualMinPerSample: 4, autoSecPerSample: 20, samplesPerDay: 200, machinePrice: 0, manualMachinePrice: 0 },
  new: { scenario: 'new', technicianCost: 70000, manualMinPerSample: 5, autoSecPerSample: 20, samplesPerDay: 100, machinePrice: 0, manualMachinePrice: 0 },
};

export function computeRoi(i: RoiInputs): RoiResult {
  const manualHoursDaily = (i.manualMinPerSample * i.samplesPerDay) / 60;                 // B12
  const manualCostAnnual = (manualHoursDaily / HOURS_PER_FTE_DAY) * i.technicianCost;     // B13
  const autoHoursDaily = ((i.autoSecPerSample / 60) * i.samplesPerDay) / 60;               // B14
  const autoCostAnnual = (autoHoursDaily / HOURS_PER_FTE_DAY) * i.technicianCost;
  const savingsAnnual = manualCostAnnual - autoCostAnnual;                                 // B17
  const hoursSavedDaily = manualHoursDaily - autoHoursDaily;                               // B18
  const netInvestment = i.scenario === 'new' ? i.machinePrice - i.manualMachinePrice : i.machinePrice;
  const paybackMonths = savingsAnnual > 0 ? (netInvestment / savingsAnnual) * 12 : Infinity; // B19 / G19

  const fiveYear: { month: number; cumulative: number }[] = [];
  for (let m = 0; m <= 60; m++) fiveYear.push({ month: m, cumulative: (savingsAnnual / 12) * m - netInvestment });

  return {
    manualHoursDaily, manualCostAnnual, autoHoursDaily, autoCostAnnual, savingsAnnual, hoursSavedDaily,
    netInvestment, paybackMonths, fteFreed: hoursSavedDaily / HOURS_PER_FTE_DAY,
    fiveYear,
  };
}

export const usd = (n: number, digits = 0) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: digits, minimumFractionDigits: digits });
