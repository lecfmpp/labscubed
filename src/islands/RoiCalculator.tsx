/* RoiCalculator — /resources/roi-calculator. Guyth's ROI spreadsheet as a three-step
   interactive tool. The math lives in src/lib/roi.ts (cell-by-cell port,
   tested against the sheet by scripts/test-roi.mjs); this file is only UI.

   The visitor picks why they are buying (automating the whole lab, or replacing
   ageing frames) and their volume. Technician cost is never asked: it is
   estimated for the visitor's country (src/lib/techCost.ts). No prices are asked
   or shown; payback is worked out with the visitor in a Lab Assessment.

   What is free and what is gated:
     free   — hours your team gets back per day, FTE equivalent, daily-hours bar
              chart (the hook)
     gated  — savings per year and over 5 years, and today's cost of manual
              testing. Locked values are never rendered into the DOM before unlock
              (only blurred placeholders). */
import React from 'react';
import { computeRoi, PAGE_DEFAULTS, usd, type RoiInputs, type Scenario } from '../lib/roi';
import { TECH_COSTS, techCostFor, detectCountry, FALLBACK_ISO } from '../lib/techCost';
import { wasUnlocked } from '../lib/leadCapture';
import LeadGate from '../components/leadmagnet/LeadGate';
import ThinkingModal, { recipients } from '../components/leadmagnet/ThinkingModal';
import { RoiThinkVisual } from '../components/leadmagnet/ThinkVisuals';
import type { LeadFields } from '../lib/leadCapture';

const first = (name?: string) => (name || '').trim().split(/\s+/)[0] || '';

const ASSET = 'roi-calculator';

type Material = 'plastics' | 'rubber';
const MACHINE: Record<Material, { name: string; href: string; img: string }> = {
  plastics: { name: 'CubeTen', href: '/plastic-testing', img: '/assets/img/media/cubeten-01.webp' },
  rubber: { name: 'CubeOne', href: '/rubber-testing', img: '/assets/img/media/cubeone-01.webp' },
};

const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ---- small controls ------------------------------------------------------ */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="lm-tip">
      <button type="button" aria-label="Why we ask this">?</button>
      <span className="lm-tip__body" role="tooltip">{children}</span>
    </span>
  );
}

/** One input box: digits only, committed on blur or Enter. */
function MiniNum({ label, unit, value, onCommit }: { label: string; unit: string; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => { setText(String(value)); }, [value]);
  const commit = (t: string) => {
    const n = parseInt(t.replace(/[^0-9]/g, ''), 10);
    if (Number.isFinite(n)) onCommit(n); else setText(String(value));
  };
  return (
    <div className="lm-num">
      <input inputMode="numeric" aria-label={label} value={text} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); }} />
      <span>{unit}</span>
    </div>
  );
}

/** A time per specimen as minutes + seconds, so both fields read the same way. Value in seconds. */
function TimeField({ label, seconds, onChange, minSec, maxSec, tip }: { label: string; seconds: number; onChange: (sec: number) => void; minSec: number; maxSec: number; tip?: React.ReactNode }) {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60), s = total % 60;
  const set = (mm: number, ss: number) => onChange(clamp(mm * 60 + ss, minSec, maxSec));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--lc-ink)' }}>{label}</span>
        {tip && <Tip>{tip}</Tip>}
      </div>
      <div className="roi__time">
        <MiniNum label={`${label}, minutes`} unit="min" value={m} onCommit={(n) => set(n, s)} />
        <MiniNum label={`${label}, seconds`} unit="sec" value={s} onCommit={(n) => set(m, Math.min(n, 59))} />
      </div>
    </div>
  );
}

/* ---- charts -------------------------------------------------------------- */
function DailyHoursBars({ manual, auto }: { manual: number; auto: number }) {
  const max = Math.max(manual, 8.5);
  const row = (label: string, v: number, hi: boolean) => (
    <div style={{ display: 'grid', gridTemplateColumns: '92px 1fr 64px', gap: 12, alignItems: 'center' }}>
      <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>{label}</span>
      <span style={{ height: 12, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', position: 'relative' }}>
        <i style={{ position: 'absolute', inset: 0, width: `${Math.max(1.5, (v / max) * 100)}%`, borderRadius: 999, background: hi ? '#fff' : 'rgba(255,255,255,0.3)', transition: 'width .26s ease' }} />
      </span>
      <b style={{ fontSize: 14, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{fmt(v)} h</b>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {row('Manual', manual, false)}
      {row('Automated', auto, true)}
      <div style={{ position: 'relative', height: 14, marginLeft: 104, marginRight: 76 }}>
        <span style={{ position: 'absolute', left: `${(8 / max) * 100}%`, top: -46, bottom: 14, borderLeft: '1px dashed rgba(255,255,255,0.3)' }} />
        <span style={{ position: 'absolute', left: `${(8 / max) * 100}%`, transform: 'translateX(-50%)', fontSize: 11, color: 'rgba(255,255,255,0.45)', whiteSpace: 'nowrap' }}>one 8-hour shift</span>
      </div>
    </div>
  );
}

/* ---- volume: batches × specimens per batch ------------------------------ */
function Stepper({ label, hint, value, onChange, min, max }: { label: string; hint: string; value: number; onChange: (n: number) => void; min: number; max: number }) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => { setText(String(value)); }, [value]);
  const commit = (t: string) => { const n = Math.round(parseFloat(t)); if (Number.isFinite(n)) onChange(clamp(n, min, max)); else setText(String(value)); };
  return (
    <div className="roi__stepper">
      <span className="roi__stepper-l">{label}</span>
      <div className="roi__stepper-c">
        <button type="button" aria-label={`Fewer: ${label}`} onClick={() => onChange(clamp(value - 1, min, max))} disabled={value <= min}>−</button>
        <input inputMode="numeric" aria-label={label} value={text} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); }} />
        <button type="button" aria-label={`More: ${label}`} onClick={() => onChange(clamp(value + 1, min, max))} disabled={value >= max}>+</button>
      </div>
      <span className="roi__stepper-h">{hint}</span>
    </div>
  );
}

/* ---- why are you buying ------------------------------------------------- */
// Both paths buy a new automated system; they differ in why, which sets the
// default manual time and what the report stresses. Keys stay 'replace' / 'new'
// so stored payloads and the e-mail function keep working:
//   'replace' = automate the whole lab (an organised manual process today, 4 min)
//   'new'     = replace ageing frames (older frames, more by hand, 5 min)
const WHY: Record<Scenario, { tag: string; title: string; desc: string; short: string; extra: string }> = {
  replace: {
    tag: 'Company goal', title: 'Automate the whole lab',
    desc: 'Automation is a company goal: more capacity with the same team, and data that goes straight to your LIMS.',
    short: 'automating the whole lab',
    extra: 'Not in this number: unattended runs outside working hours, and the capacity they add without hiring.',
  },
  new: {
    tag: 'Ageing equipment', title: 'Replace ageing test frames',
    desc: 'Your frames are old: slow, typed-in data, hard to service. Replace them with one that runs the test itself.',
    short: 'replacing ageing test frames',
    extra: 'Not in this number: downtime, repairs and recalibration of ageing frames, and software that is no longer supported.',
  },
};

/* ---- main ---------------------------------------------------------------- */
export default function RoiCalculator() {
  const [scenario, setScenario] = React.useState<Scenario>('replace');
  const [material, setMaterial] = React.useState<Material>('plastics');
  const [country, setCountry] = React.useState<string>(FALLBACK_ISO);
  const [countryKnown, setCountryKnown] = React.useState(false);
  const [inp, setInp] = React.useState<RoiInputs>({ ...PAGE_DEFAULTS.replace, technicianCost: techCostFor(FALLBACK_ISO).usd });
  const [batches, setBatches] = React.useState(40);
  const [perBatch, setPerBatch] = React.useState(5);
  const [advanced, setAdvanced] = React.useState(false);
  const [unlocked, setUnlocked] = React.useState<{ name?: string } | null>(null);
  const [thinking, setThinking] = React.useState<LeadFields | null>(null);

  const applyCountry = (iso: string) => {
    const c = techCostFor(iso);
    setCountry(c.iso2);
    setInp((p) => ({ ...p, technicianCost: c.usd }));
  };

  // "Change country" in the results panel opens Step 3 and moves focus to the country picker.
  const openCost = () => {
    setAdvanced(true);
    requestAnimationFrame(() => {
      const el = document.getElementById('roi-country') as HTMLSelectElement | null;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    });
  };

  React.useEffect(() => { setUnlocked(wasUnlocked(ASSET)); }, []);
  React.useEffect(() => {
    let live = true;
    detectCountry().then((iso) => {
      if (!live || !iso) return;
      const c = techCostFor(iso);
      if (c.iso2 === iso) setCountryKnown(true);
      applyCountry(iso);
    });
    return () => { live = false; };
  }, []);

  const pickScenario = (s: Scenario) => {
    setScenario(s);
    // Keep the lab's own volume and times; swap only the path's default manual time.
    setInp((p) => ({ ...p, scenario: s, manualMinPerSample: PAGE_DEFAULTS[s].manualMinPerSample }));
  };
  const set = (k: keyof RoiInputs) => (v: number) => setInp((p) => ({ ...p, [k]: v }));
  // Specimens a day = batches (or materials) tested a day × specimens per batch.
  React.useEffect(() => { setInp((p) => ({ ...p, samplesPerDay: batches * perBatch })); }, [batches, perBatch]);

  const r = computeRoi(inp);
  const m = MACHINE[material];
  const why = WHY[scenario];
  const tc = techCostFor(country);
  const volumeLabel = inp.samplesPerDay < 20 ? '1–19 samples/day' : inp.samplesPerDay <= 50 ? '20–50 samples/day' : inp.samplesPerDay <= 150 ? '51–150 samples/day' : '150+ samples/day';
  const costLine = countryKnown || country !== FALLBACK_ISO ? `estimated for ${tc.country}` : `US estimate`;

  const toolPayload = () => ({
    material, machine: m.name, inputs: { ...inp, machinePrice: 0, manualMachinePrice: 0 },
    techCost: { country: tc.country, iso2: tc.iso2, usd: tc.usd },
    volume: { batches, perBatch },
    results: {
      manualHoursDaily: +r.manualHoursDaily.toFixed(2), autoHoursDaily: +r.autoHoursDaily.toFixed(2), hoursSavedDaily: +r.hoursSavedDaily.toFixed(2),
      savingsAnnual: +r.savingsAnnual.toFixed(2), paybackMonths: null, netInvestment: null,
    },
  });

  return (
    <div className="roi">
      <div className="roi__grid">
        {/* ---------- inputs ---------- */}
        <div className="roi__inputs">
          <section className="roi__step" aria-labelledby="roi-s1">
            <div className="roi__stepn">Step 1 of 3</div>
            <h3 id="roi-s1" className="roi__steph">Why are you looking at automation?</h3>
            <div className="lm-grid-2 lm-mt-24" style={{ gap: 12 }}>
              {(['replace', 'new'] as Scenario[]).map((k) => (
                <button key={k} type="button" className="lm-opt" aria-pressed={scenario === k} onClick={() => pickScenario(k)}>
                  <span className="lm-opt__tag">{WHY[k].tag}</span>
                  <span className="lm-opt__t">{WHY[k].title}</span>
                  <span className="lm-opt__d">{WHY[k].desc}</span>
                </button>
              ))}
            </div>
            <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>Material you test</span>
              <div className="lm-seg" role="group" aria-label="Material">
                <button type="button" aria-pressed={material === 'plastics'} onClick={() => setMaterial('plastics')}>Plastics</button>
                <button type="button" aria-pressed={material === 'rubber'} onClick={() => setMaterial('rubber')}>Rubber</button>
              </div>
            </div>
          </section>

          <section className="roi__step" aria-labelledby="roi-s2">
            <div className="roi__stepn">Step 2 of 3</div>
            <h3 id="roi-s2" className="roi__steph">How many specimens do you test a day?</h3>
            <p className="roi__stepd">Count the batches, lots or materials you test on a normal day, across all shifts, and how many specimens you pull from each.</p>
            <div className="roi__steppers">
              <Stepper label="Batches or materials a day" hint="Each lot, compound or material you test" value={batches} onChange={setBatches} min={1} max={200} />
              <Stepper label="Specimens per batch" hint="ASTM D638 calls for at least 5" value={perBatch} onChange={setPerBatch} min={1} max={50} />
            </div>
            <div className="roi__eq" aria-live="polite">
              <span>{batches}</span><i>×</i><span>{perBatch}</span><i>=</i>
              <b className="roi__vol">{inp.samplesPerDay}</b>
              <span className="roi__eq-u">specimens / day</span>
            </div>
          </section>

          <section className="roi__step" aria-labelledby="roi-s3">
            <div className="roi__stepn">Step 3 of 3 · optional</div>
            <button type="button" className="roi__adv" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
              <h3 id="roi-s3" className="roi__steph" style={{ margin: 0 }}>Fine-tune to your lab</h3>
              <span className="roi__advicon" aria-hidden="true">{advanced ? '−' : '+'}</span>
            </button>
            <p className="roi__stepd">Times come from studies with current customers, and technician cost from official wage data for your country. Change them if you have your own figures.</p>
            <div className="roi__advbody" data-open={advanced}>
              <div>
                <div className="lm-grid-2" style={{ gap: 16, paddingTop: 18 }}>
                  <TimeField label="Manual time per specimen" seconds={inp.manualMinPerSample * 60} onChange={(sec) => setInp((p) => ({ ...p, manualMinPerSample: sec / 60 }))} minSec={30} maxSec={1800}
                    tip="Hands-on time for one specimen tested manually: measure, type in dimensions, load, attach the extensometer, run, unload, record. Customer time studies put it at 4–5 minutes." />
                  <TimeField label="Operator time with automation" seconds={inp.autoSecPerSample} onChange={set('autoSecPerSample')} minSec={5} maxSec={300}
                    tip="Hands-on time per specimen once the system runs the test: placing it in the tray and reviewing the result. The machine's own cycle time is not technician time." />
                </div>
                <div className="roi__tc">
                  <label htmlFor="roi-country" className="roi__tc-l">Technician cost: country of your lab</label>
                  <div className="roi__tc-row">
                    <select id="roi-country" value={country} onChange={(e) => { applyCountry(e.target.value); setCountryKnown(true); }}>
                      {[...TECH_COSTS].sort((a, b) => a.country.localeCompare(b.country)).map((c) => <option key={c.iso2} value={c.iso2}>{c.country}</option>)}
                    </select>
                    <span className="roi__tc-v"><b>{usd(inp.technicianCost)}</b> / technician-year</span>
                  </div>
                  <p className="roi__tc-h">{tc.basis} Not listed? We use the US figure. Sources are listed below the calculator.</p>
                </div>
                <button type="button" className="hc__link" style={{ marginTop: 14, fontSize: 13, color: 'var(--text-muted)' }}
                  onClick={() => setInp((p) => ({ ...p, manualMinPerSample: PAGE_DEFAULTS[scenario].manualMinPerSample, autoSecPerSample: PAGE_DEFAULTS[scenario].autoSecPerSample }))}>Reset to defaults</button>
              </div>
            </div>
          </section>
        </div>

        {/* ---------- results ---------- */}
        <aside className="roi__out" aria-live="polite">
          <div className="lm-panel">
            <span className="lm-panel__glow" aria-hidden="true" />
            <div className="lm-kicker lm-kicker--light">Your estimate · live</div>
            <div style={{ marginTop: 16, fontSize: 15, color: 'rgba(255,255,255,0.7)' }}>Hands-on time your team gets back</div>
            <div className="lm-big" style={{ marginTop: 10 }}>{fmt(r.hoursSavedDaily)}<small>h / day</small></div>
            <div style={{ marginTop: 10, fontSize: 14, color: 'rgba(255,255,255,0.55)' }}>
              That is <b style={{ color: '#fff' }}>{fmt(r.fteFreed, 2)} technician{r.fteFreed >= 0.995 && r.fteFreed < 1.005 ? '' : 's'}</b> of daily capacity, freed for analysis and method work.
            </div>
            <hr className="lm-rule" />
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.55)', marginBottom: 14 }}>Hands-on hours per day</div>
            <DailyHoursBars manual={r.manualHoursDaily} auto={r.autoHoursDaily} />
            <hr className="lm-rule" />
            <div className="roi__cost">
              <span>Technician cost <b>{usd(inp.technicianCost)}/yr</b>, {costLine} (salary + employer costs)</span>
              <button type="button" onClick={openCost}>Change country in Step 3</button>
            </div>
            <hr className="lm-rule" />

            {unlocked ? (
              <div className="lm-fade">
                <p className="lm-hello">{first(unlocked.name) ? `${first(unlocked.name)}, here` : 'Here'} is your report at {inp.samplesPerDay} specimens a day. Change any input and it updates.</p>
                <div className="lm-tiles">
                  <div className="lm-tile"><b>{usd(r.savingsAnnual)}</b><span>Labour cost saved per year</span></div>
                  <div className="lm-tile"><b>{usd(r.savingsAnnual * 5)}</b><span>Labour cost saved over 5 years</span></div>
                  <div className="lm-tile"><b>{usd(r.manualCostAnnual)}</b><span>What manual testing costs you per year today</span></div>
                  <div className="lm-tile"><b>{fmt(r.fteFreed, 2)}</b><span>Technicians freed for other work</span></div>
                </div>
                <div style={{ marginTop: 24, padding: '20px 22px', borderRadius: 16, background: 'rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>Payback, worked out with you</div>
                  <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.55, color: 'rgba(255,255,255,0.65)' }}>
                    {why.extra} System prices depend on configuration, so payback comes from a Lab Assessment with your real specimen mix and shifts.
                  </p>
                </div>
                <div style={{ marginTop: 24, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <a className="roi__cta" href="/get-a-quote">Book a Lab Assessment</a>
                  <button type="button" className="roi__ghost" onClick={() => window.print()}>Print or save as PDF</button>
                </div>
              </div>
            ) : (
              <div>
                <div className="lm-lock">
                  <div className="lm-lock__ghost" aria-hidden="true">
                    <div className="lm-tiles">
                      <div className="lm-tile"><b>$000,000</b><span>Labour cost saved per year</span></div>
                      <div className="lm-tile"><b>$000,000</b><span>Saved over 5 years</span></div>
                      <div className="lm-tile"><b>$000,000</b><span>Cost of manual testing today</span></div>
                      <div className="lm-tile"><b>0.00</b><span>Technicians freed</span></div>
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 22 }}>
                  <div className="lm-lock__badge">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" /></svg>
                    Unlock your savings report
                  </div>
                  <p style={{ margin: '10px 0 18px', fontSize: 14.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.6)' }}>
                    Savings per year and over 5 years, and what manual testing costs you today. Calculated from your inputs, instantly, and e-mailed to you.
                  </p>
                  <LeadGate asset={ASSET} dark cta="Show my savings" tool={toolPayload} volume={volumeLabel} materials={material === 'plastics' ? 'Plastics' : 'Rubber'}
                    onUnlocked={(f) => setThinking(f)} />
                </div>
              </div>
            )}
          </div>
          <p className="lm-caption">Estimate for budgeting. It counts technician time only: no maintenance, consumables, financing or extra capacity revenue. See how it is calculated below.</p>
        </aside>
      </div>
      {thinking && (
        <ThinkingModal
          title={`Thanks${first(thinking.name) ? `, ${first(thinking.name)}` : ''}. Building your savings report.`}
          steps={[
            `Reading your lab: ${inp.samplesPerDay} specimens a day, ${why.short}`,
            `Manual hands-on time: ${fmt(r.manualHoursDaily)} h a day at ${inp.manualMinPerSample} min per specimen`,
            `With the ${m.name}: ${fmt(r.autoHoursDaily)} h a day at ${inp.autoSecPerSample} s per specimen`,
            `Pricing the ${fmt(r.hoursSavedDaily)} h difference at ${usd(inp.technicianCost)} per technician-year (${tc.country})`,
            `Totalling a year of manual testing: ${usd(r.manualCostAnnual)}`,
            `Labour saving: ${usd(r.savingsAnnual)} a year, ${usd(r.savingsAnnual * 5)} over 5 years`,
            `Emailing the report to ${recipients(thinking.email, thinking.colleagues)}`,
          ]}
          doneLabel="Report ready."
          visual={({ n, stepMs }) => <RoiThinkVisual n={n} stepMs={stepMs} manualH={r.manualHoursDaily} autoH={r.autoHoursDaily} series={r.fiveYear} payback={Infinity} />}
          onDone={() => { setUnlocked({ name: thinking.name }); setThinking(null); }}
        />
      )}
    </div>
  );
}
