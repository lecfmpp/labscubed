/* RoiCalculator — /resources/roi-calculator. Guyth's ROI spreadsheet as a three-step
   interactive tool. The math lives in src/lib/roi.ts (cell-by-cell port,
   tested against the sheet by scripts/test-roi.mjs); this file is only UI.

   What is free and what is gated:
     free   — hours your team gets back per day, FTE equivalent, daily-hours bar
              chart (the hook: it needs no prices to be true)
     gated  — annual savings and today's cost of manual testing; with a price the
              visitor enters from their own quote, also payback months, 5-year net,
              the cash-flow chart and volume sensitivity. LabsCubed publishes no
              prices, so the price fields start empty. Locked values are never
              rendered into the DOM before unlock (only blurred placeholders). */
import React from 'react';
import { computeRoi, PAGE_DEFAULTS, hasInvestment, usd, type RoiInputs, type Scenario } from '../lib/roi';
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

function NumField({ label, unit, value, onChange, min, max, step = 1, tip, placeholder, dark }: { label: string; unit: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; tip?: React.ReactNode; placeholder?: string; dark?: boolean }) {
  // With a placeholder, 0 means "not entered" and shows as an empty field.
  const show = (v: number) => (placeholder && v === 0 ? '' : String(v));
  const [text, setText] = React.useState(show(value));
  React.useEffect(() => { setText(show(value)); }, [value]);
  const commit = (t: string) => {
    if (placeholder && !t.trim()) { onChange(0); return; }
    const n = parseFloat(t.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n)) onChange(clamp(n, min, max)); else setText(show(value));
  };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 13.5, fontWeight: 500, color: dark ? '#fff' : 'var(--lc-ink)' }}>{label}</span>
        {tip && <Tip>{tip}</Tip>}
      </div>
      <div className="lm-num">
        <input inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); }} step={step} />
        <span>{unit}</span>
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

function CashChart({ series, payback }: { series: { month: number; cumulative: number }[]; payback: number }) {
  const W = 560, H = 230, L = 58, R = 12, T = 14, B = 34;
  const ys = series.map((p) => p.cumulative);
  const yMin = Math.min(0, ...ys), yMax = Math.max(0, ...ys);
  const x = (m: number) => L + (m / 60) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - T - B);
  const d = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.month).toFixed(1)},${y(p.cumulative).toFixed(1)}`).join(' ');
  // "Nice" tick step (1, 2 or 5 × 10^n) so zero is always a labelled line.
  const raw = (yMax - yMin) / 4 || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((f) => f * mag).find((v) => v >= raw) as number;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / step) * step; v <= yMax + 1e-6; v += step) yTicks.push(v);
  const k = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${Math.round(v / 1000)}k`);
  return (
    <div className="lm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cumulative net cash position over five years; break-even at ${fmt(payback)} months`}>
        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" />
            <text x={L - 10} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.45)">{v === 0 ? '$0' : `${v < 0 ? '−' : ''}$${k(Math.abs(v))}`}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,0.35)" />
        {[0, 12, 24, 36, 48, 60].map((m) => <text key={m} x={x(m)} y={H - 10} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.45)">{m === 0 ? 'Today' : `Yr ${m / 12}`}</text>)}
        <path d={`${d} L${x(60)},${y(0)} L${x(0)},${y(0)} Z`} fill="rgba(255,255,255,0.06)" />
        <path d={d} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {payback <= 60 && (
          <g>
            <line x1={x(payback)} x2={x(payback)} y1={T} y2={H - B} stroke="rgba(255,255,255,0.4)" strokeDasharray="3 4" />
            <circle cx={x(payback)} cy={y(0)} r="5.5" fill="#000" stroke="var(--lc-teal)" strokeWidth="2.5" />
            <text x={x(payback) + (payback > 44 ? -10 : 10)} y={T + 12} textAnchor={payback > 44 ? 'end' : 'start'} fontSize="12" fontWeight="600" fill="#fff">Break-even · month {fmt(payback)}</text>
          </g>
        )}
      </svg>
    </div>
  );
}

function Sensitivity({ base }: { base: RoiInputs }) {
  const W = 560, H = 190, L = 44, R = 12, T = 12, B = 34;
  const pts: { s: number; p: number }[] = [];
  for (let s = 20; s <= 400; s += 10) pts.push({ s, p: computeRoi({ ...base, samplesPerDay: s }).paybackMonths });
  const yMax = 48;
  const x = (s: number) => L + ((s - 20) / 380) * (W - L - R);
  const y = (p: number) => T + (1 - Math.min(p, yMax) / yMax) * (H - T - B);
  const d = pts.map((q, i) => `${i ? 'L' : 'M'}${x(q.s).toFixed(1)},${y(q.p).toFixed(1)}`).join(' ');
  const cur = clamp(base.samplesPerDay, 20, 400);
  const curP = computeRoi(base).paybackMonths;
  return (
    <div className="lm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Payback in months against specimens per day">
        {[0, 12, 24, 36, 48].map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.45)">{v === 48 ? '48+' : v}</text></g>
        ))}
        {[20, 100, 200, 300, 400].map((s) => <text key={s} x={x(s)} y={H - 10} textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.45)">{s}/day</text>)}
        <path d={d} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2" />
        {Number.isFinite(curP) && <circle cx={x(cur)} cy={y(curP)} r="6" fill="var(--lc-teal)" />}
      </svg>
    </div>
  );
}

/* ---- price fields (empty until the visitor enters their quote) ---------- */
function PriceFields({ inp, scenario, machine, set, dark }: { inp: RoiInputs; scenario: Scenario; machine: string; set: (k: keyof RoiInputs) => (v: number) => void; dark?: boolean }) {
  return (
    <>
      <NumField dark={dark} label={scenario === 'new' ? `${machine} price from your quote` : 'System price from your quote'} unit="USD" value={inp.machinePrice} onChange={set('machinePrice')} min={0} max={10000000}
        placeholder="Your quote" tip="Prices vary with configuration, so the calculator has no default. Use the figure from your quote; leave it empty to see hours and savings only." />
      {scenario === 'new' && (
        <NumField dark={dark} label="Manual frame you'd buy instead" unit="USD" value={inp.manualMachinePrice} onChange={set('manualMachinePrice')} min={0} max={10000000}
          placeholder="Its quote" tip="If you need a new frame either way, only the difference in price has to be paid back by the time saved." />
      )}
    </>
  );
}

/* ---- main ---------------------------------------------------------------- */
export default function RoiCalculator() {
  const [scenario, setScenario] = React.useState<Scenario>('replace');
  const [material, setMaterial] = React.useState<Material>('plastics');
  const [inp, setInp] = React.useState<RoiInputs>(PAGE_DEFAULTS.replace);
  const [advanced, setAdvanced] = React.useState(false);
  const [unlocked, setUnlocked] = React.useState<{ name?: string } | null>(null);
  const [thinking, setThinking] = React.useState<LeadFields | null>(null);

  React.useEffect(() => { setUnlocked(wasUnlocked(ASSET)); }, []);

  const pickScenario = (s: Scenario) => {
    setScenario(s);
    // Keep the lab's own volume, costs and any price they entered; swap only the
    // scenario's default manual time.
    setInp((p) => ({ ...p, scenario: s, manualMinPerSample: PAGE_DEFAULTS[s].manualMinPerSample, manualMachinePrice: s === 'new' ? p.manualMachinePrice : 0 }));
  };
  const set = (k: keyof RoiInputs) => (v: number) => setInp((p) => ({ ...p, [k]: v }));

  const r = computeRoi(inp);
  const priced = hasInvestment(inp);
  const m = MACHINE[material];
  const fill = `${((inp.samplesPerDay - 10) / (400 - 10)) * 100}%`;
  const volumeLabel = inp.samplesPerDay < 20 ? '1–19 samples/day' : inp.samplesPerDay <= 50 ? '20–50 samples/day' : inp.samplesPerDay <= 150 ? '51–150 samples/day' : '150+ samples/day';

  const toolPayload = () => ({
    material, machine: m.name, inputs: inp,
    results: {
      manualHoursDaily: +r.manualHoursDaily.toFixed(2), autoHoursDaily: +r.autoHoursDaily.toFixed(2), hoursSavedDaily: +r.hoursSavedDaily.toFixed(2),
      savingsAnnual: +r.savingsAnnual.toFixed(2), paybackMonths: priced ? +r.paybackMonths.toFixed(2) : null, netInvestment: priced ? r.netInvestment : null,
    },
  });

  return (
    <div className="roi">
      <div className="roi__grid">
        {/* ---------- inputs ---------- */}
        <div className="roi__inputs">
          <section className="roi__step" aria-labelledby="roi-s1">
            <div className="roi__stepn">Step 1 of 3</div>
            <h3 id="roi-s1" className="roi__steph">What are you deciding?</h3>
            <div className="lm-grid-2 lm-mt-24" style={{ gap: 12 }}>
              <button type="button" className="lm-opt" aria-pressed={scenario === 'replace'} onClick={() => pickScenario('replace')}>
                <span className="lm-opt__tag">Most labs</span>
                <span className="lm-opt__t">Automate an existing process</span>
                <span className="lm-opt__d">You already test manually. Payback is the full system cost against the technician time it frees.</span>
              </button>
              <button type="button" className="lm-opt" aria-pressed={scenario === 'new'} onClick={() => pickScenario('new')}>
                <span className="lm-opt__tag">New capacity</span>
                <span className="lm-opt__t">Buy new: automated vs manual</span>
                <span className="lm-opt__d">You need a frame anyway. Payback counts only the price difference over a manual machine.</span>
              </button>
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
            <p className="roi__stepd">Tensile or tear specimens, across all shifts. This is the number that moves the result most.</p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 18 }}>
              <span className="roi__vol">{inp.samplesPerDay}</span>
              <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>specimens / day</span>
            </div>
            <input className="lm-range" type="range" min={10} max={400} step={5} value={inp.samplesPerDay} style={{ ['--fill' as any]: fill, marginTop: 18 }}
              aria-label="Specimens per day" onChange={(e) => set('samplesPerDay')(+e.target.value)} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}><span>10</span><span>400</span></div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              {[25, 50, 100, 200].map((n) => (
                <button key={n} type="button" className="roi__chip" aria-pressed={inp.samplesPerDay === n} onClick={() => set('samplesPerDay')(n)}>{n}/day</button>
              ))}
            </div>
          </section>

          <section className="roi__step" aria-labelledby="roi-s3">
            <div className="roi__stepn">Step 3 of 3 · optional</div>
            <button type="button" className="roi__adv" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
              <h3 id="roi-s3" className="roi__steph" style={{ margin: 0 }}>Fine-tune to your lab</h3>
              <span className="roi__advicon" aria-hidden="true">{advanced ? '−' : '+'}</span>
            </button>
            <p className="roi__stepd">Defaults come from time studies with current customers. Change any of them to your own numbers, and add the price from your quote to see payback.</p>
            <div className="roi__advbody" data-open={advanced}>
              <div>
                <div className="lm-grid-2" style={{ gap: 16, paddingTop: 18 }}>
                  <NumField label="Technician cost" unit="USD / yr" value={inp.technicianCost} onChange={set('technicianCost')} min={10000} max={300000}
                    tip="Salary plus overhead (benefits, payroll taxes, space) for one full-time technician. The model turns hours into money with this figure." />
                  <NumField label="Manual time per specimen" unit="min" value={inp.manualMinPerSample} onChange={set('manualMinPerSample')} min={0.5} max={30} step={0.5}
                    tip="Hands-on time for one specimen tested manually: measure, type in dimensions, load, attach the extensometer, run, unload, record. Customer time studies put it at 4–5 minutes." />
                  <NumField label="Operator time with automation" unit="sec" value={inp.autoSecPerSample} onChange={set('autoSecPerSample')} min={5} max={300}
                    tip="Hands-on time per specimen once the system runs the test: placing it in the tray and reviewing the result. The machine's own cycle time is not technician time." />
                  <PriceFields inp={inp} scenario={scenario} machine={m.name} set={set} />
                </div>
                <button type="button" className="hc__link" style={{ marginTop: 14, fontSize: 13, color: 'var(--text-muted)' }}
                  onClick={() => setInp((p) => ({ ...PAGE_DEFAULTS[scenario], samplesPerDay: p.samplesPerDay }))}>Reset to defaults</button>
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

            {unlocked ? (
              <div className="lm-fade">
                <p className="lm-hello">{first(unlocked.name) ? `${first(unlocked.name)}, here` : 'Here'} is your report at {inp.samplesPerDay} specimens a day. Change any input and it updates.</p>
                <div className="lm-tiles">
                  <div className="lm-tile"><b>{usd(r.savingsAnnual)}</b><span>Labour cost saved per year</span></div>
                  <div className="lm-tile"><b>{usd(r.manualCostAnnual)}</b><span>What manual testing costs you per year today</span></div>
                  {priced && <div className="lm-tile"><b>{Number.isFinite(r.paybackMonths) ? `${fmt(r.paybackMonths)} mo` : 'n/a'}</b><span>Payback period</span></div>}
                  {priced && <div className="lm-tile"><b>{usd(r.savingsAnnual * 5 - r.netInvestment)}</b><span>Net position after 5 years</span></div>}
                </div>
                {priced ? (
                  <>
                    <div style={{ marginTop: 26, fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.55)' }}>Cumulative cash position</div>
                    <div style={{ marginTop: 12 }}><CashChart series={r.fiveYear} payback={r.paybackMonths} /></div>
                    <div style={{ marginTop: 22, fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.55)' }}>Payback (months) if your volume changes</div>
                    <div style={{ marginTop: 12 }}><Sensitivity base={inp} /></div>
                  </>
                ) : (
                  <div style={{ marginTop: 24, padding: '20px 22px', borderRadius: 16, background: 'rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>Payback needs your price</div>
                    <p style={{ margin: '6px 0 16px', fontSize: 14, lineHeight: 1.55, color: 'rgba(255,255,255,0.65)' }}>
                      System prices vary with configuration, so we don't publish them. Enter the figure from your quote for payback, the 5-year cash flow and volume sensitivity, or book a Lab Assessment and we'll work it out with your real specimen mix.
                    </p>
                    <div className="lm-grid-2" style={{ gap: 16 }}><PriceFields inp={inp} scenario={scenario} machine={m.name} set={set} dark /></div>
                  </div>
                )}
                <div style={{ marginTop: 24, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <a className="roi__cta" href="/get-a-quote">{priced ? `Get a quote for the ${m.name}` : 'Book a Lab Assessment'}</a>
                  <button type="button" className="roi__ghost" onClick={() => window.print()}>Print or save as PDF</button>
                </div>
              </div>
            ) : (
              <div>
                <div className="lm-lock">
                  <div className="lm-lock__ghost" aria-hidden="true">
                    <div className="lm-tiles">
                      <div className="lm-tile"><b>$000,000</b><span>Labour cost saved per year</span></div>
                      <div className="lm-tile"><b>$000,000</b><span>Cost of manual testing today</span></div>
                      <div className="lm-tile"><b>00.0 mo</b><span>Payback period</span></div>
                      <div className="lm-tile"><b>$000,000</b><span>Net position after 5 years</span></div>
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 22 }}>
                  <div className="lm-lock__badge">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" /></svg>
                    Unlock your savings report
                  </div>
                  <p style={{ margin: '10px 0 18px', fontSize: 14.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.6)' }}>
                    Yearly savings and what manual testing costs you today. Add the price from your quote for payback, a 5-year cash-flow chart and how payback moves with volume. Calculated from your inputs, instantly.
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
            `Reading your lab: ${inp.samplesPerDay} specimens a day, ${scenario === 'replace' ? 'automating an existing process' : 'buying new, automated vs manual'}`,
            `Manual hands-on time: ${fmt(r.manualHoursDaily)} h a day at ${inp.manualMinPerSample} min per specimen`,
            `With the ${m.name}: ${fmt(r.autoHoursDaily)} h a day at ${inp.autoSecPerSample} s per specimen`,
            `Pricing the ${fmt(r.hoursSavedDaily)} h difference at ${usd(inp.technicianCost)} per technician-year`,
            ...(priced ? [`Projecting 60 months of cash flow against ${usd(r.netInvestment)}`, 'Finding your break-even month'] : [`Totalling a year of manual testing: ${usd(r.manualCostAnnual)}`, `Yearly labour saving: ${usd(r.savingsAnnual)}`]),
            `Emailing the report to ${recipients(thinking.email, thinking.colleagues)}`,
          ]}
          doneLabel="Report ready."
          visual={({ n, stepMs }) => <RoiThinkVisual n={n} stepMs={stepMs} manualH={r.manualHoursDaily} autoH={r.autoHoursDaily} series={r.fiveYear} payback={priced ? r.paybackMonths : Infinity} />}
          onDone={() => { setUnlocked({ name: thinking.name }); setThinking(null); }}
        />
      )}
    </div>
  );
}
