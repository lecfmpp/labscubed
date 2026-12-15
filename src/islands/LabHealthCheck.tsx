/* LabHealthCheck — the interactive assessment on the plastics tensile guide
   page. Ten questions, one per "most common error" in the guide (section 5),
   each answered Always / Sometimes / Not yet. Free: an overall score and the
   number of gaps. Gated: the score by area, every gap ranked with the fix from
   the guide, which gaps automation takes over (guide section 6) and which stay
   method work, plus the 9-page guide itself.

   Scoring is deliberately simple and shown on the page: Always = 2,
   Sometimes = 1, Not yet = 0, weighted by how directly the error moves the
   reported number (weight 3 = changes strength/modulus on every specimen,
   2 = adds scatter, 1 = traceability). Score = points / max × 100. */
import React from 'react';
import { wasUnlocked } from '../lib/leadCapture';
import LeadGate from '../components/leadmagnet/LeadGate';
import ThinkingModal, { recipients } from '../components/leadmagnet/ThinkingModal';
import { HealthThinkVisual } from '../components/leadmagnet/ThinkVisuals';
import type { LeadFields } from '../lib/leadCapture';

const ASSET = 'plastics-tensile-guide';

type Area = 'Method' | 'Specimens' | 'Test setup' | 'Data';
interface Q { id: number; area: Area; weight: 1 | 2 | 3; q: string; why: string; gap: string; fix: string; automation: 'yes' | 'partly' | 'no' }

const QUESTIONS: Q[] = [
  { id: 1, area: 'Method', weight: 3, q: 'Do you keep one locked method per standard, with the standard and edition named on every report?',
    why: 'An ISO 527 specimen run with a D638 speed and modulus calculation is neither an ISO nor an ASTM result.',
    gap: 'Methods mix ASTM D638 and ISO 527 settings', fix: 'Lock one method per standard and print the standard and edition (for example ISO 527-2:2025) on every report.', automation: 'no' },
  { id: 2, area: 'Specimens', weight: 2, q: 'Are specimens conditioned to D618 Procedure A or ISO 291, and tested within a fixed window after leaving the chamber?',
    why: 'Moisture changes results, most of all in PA, PET and PBT.',
    gap: 'Conditioning time and time-to-test vary', fix: 'Condition to D618 Procedure A or ISO 291, log time in and out, and test within a fixed window after removal.', automation: 'partly' },
  { id: 3, area: 'Specimens', weight: 3, q: 'Do you measure the width and thickness of each specimen instead of using nominal dimensions?',
    why: 'Stress is force over measured cross-section: a thickness error goes straight into strength and modulus.',
    gap: 'Nominal dimensions used instead of measured ones', fix: 'Measure width (to 0.1 mm) and thickness (to 0.01 mm) on every specimen, following ISO 16012 or ISO 23529. Do not take the thickness at the edge or directly at the centre of the width. For injection-moulded specimens, measuring within 5 mm midway between the shoulders is enough.', automation: 'yes' },
  { id: 4, area: 'Test setup', weight: 3, q: 'Is every specimen aligned with the pull axis, with stops or centring pins, and frame alignment checked on a schedule?',
    why: 'Off-axis gripping adds bending: modulus reads low and failures start at one edge.',
    gap: 'Alignment depends on the operator', fix: 'Use alignment stops or centring pins, apply a small tension before fully closing the grips, and check frame alignment on a schedule.', automation: 'yes' },
  { id: 5, area: 'Test setup', weight: 2, q: 'Are grip faces chosen for the material, and are shoulder or jaw breaks discarded and replaced?',
    why: 'Slippage shows as steps in the curve; jaw breaks are invalid results.',
    gap: 'Slippage or jaw breaks reach the data set', fix: 'Pick grip faces for the material, wider than the specimen; discard and replace shoulder breaks as the standard defines.', automation: 'partly' },
  { id: 6, area: 'Method', weight: 3, q: 'Is the test speed taken from the standard or material specification, and printed on every report?',
    why: 'Plastics are viscoelastic: faster tests report higher modulus and strength and lower elongation.',
    gap: 'Test speed changed to save time, or not reported', fix: 'Take the speed from the standard or material specification and report it every time.', automation: 'no' },
  { id: 7, area: 'Test setup', weight: 3, q: 'Is modulus measured with an extensometer that meets your standard’s accuracy (never from crosshead travel)?',
    why: 'Crosshead travel includes grip seating and frame compliance. ISO 527-1 is stricter than D638 here.',
    gap: 'Modulus from crosshead travel or an under-spec extensometer', fix: 'Use an extensometer that meets the standard in use (ISO 527-1 is the stricter) and keep it on through the modulus range.', automation: 'partly' },
  { id: 8, area: 'Method', weight: 2, q: 'Is the preload set, within the ISO 527-1 prestrain limit, and identical for every specimen?',
    why: 'Too much preload moves the start of the modulus chord out of the elastic region; too little leaves slack.',
    gap: 'Preload not controlled', fix: 'Keep preload within the ISO 527-1 prestrain limit and identical across the set; apply toe compensation for D638 where needed.', automation: 'no' },
  { id: 9, area: 'Data', weight: 2, q: 'Do you test at least five specimens per direction, and keep every valid result (no "bad" values removed)?',
    why: 'The variability is part of the material. Only defined invalid failures may be excluded.',
    gap: 'Too few specimens, or valid results excluded', fix: 'Test at least five specimens for each direction of testing (ten for anisotropic materials under D638). Discard only specimens that break or slip inside the grips, and replace them.', automation: 'no' },
  { id: 10, area: 'Data', weight: 1, q: 'Are dimensions and results captured straight from the instruments, tied to the specimen ID, with an audit trail?',
    why: 'Typed IDs, thicknesses and results create errors no statistical check will catch.',
    gap: 'Results transcribed by hand', fix: 'Capture dimensions and results directly from the instruments against the specimen ID, with an audit trail.', automation: 'yes' },
];

const ANSWERS = [
  { v: 2, label: 'Always' },
  { v: 1, label: 'Sometimes' },
  { v: 0, label: 'Not yet' },
] as const;

const AREAS: Area[] = ['Method', 'Specimens', 'Test setup', 'Data'];
const MAX = QUESTIONS.reduce((s, q) => s + q.weight * 2, 0);

function band(score: number) {
  if (score >= 85) return { label: 'Audit-ready', line: 'Your process covers the points that most often move tensile results. The full report shows the few places left to tighten.' };
  if (score >= 60) return { label: 'Some exposure', line: 'Most of the method is under control, but a few gaps can move modulus and strength between operators and labs.' };
  return { label: 'At risk', line: 'Several of the errors that change reported strength and modulus are open. Two labs testing the same grade could disagree.' };
}

function Gauge({ score }: { score: number }) {
  // Half-ring gauge, 0–100. Static (no animated counter): it redraws per answer.
  const r = 80, c = Math.PI * r;
  return (
    <svg viewBox="0 0 200 116" width="200" height="116" role="img" aria-label={`Score ${score} out of 100`}>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="14" strokeLinecap="round" />
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--lc-teal)" strokeWidth="14" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} style={{ transition: 'stroke-dasharray .26s ease' }} />
      <text x="100" y="92" textAnchor="middle" fontSize="44" fontWeight="700" fill="#fff" letterSpacing="-2">{score}</text>
      <text x="100" y="112" textAnchor="middle" fontSize="11" fill="rgba(255,255,255,0.5)">out of 100</text>
    </svg>
  );
}

export default function LabHealthCheck() {
  const [ans, setAns] = React.useState<Record<number, number>>({});
  const [i, setI] = React.useState(0);
  const [standard, setStandard] = React.useState<'ASTM D638' | 'ISO 527' | 'Both'>('Both');
  const [unlocked, setUnlocked] = React.useState(false);
  const [scored, setScored] = React.useState(false);       // the analysis modal has run once
  const [analysing, setAnalysing] = React.useState(false);
  const [building, setBuilding] = React.useState<LeadFields | null>(null);
  const qRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => { setUnlocked(!!wasUnlocked(ASSET)); }, []);

  const answered = Object.keys(ans).length;
  const done = answered === QUESTIONS.length;
  const points = QUESTIONS.reduce((s, q) => s + (ans[q.id] ?? 0) * q.weight, 0);
  const score = Math.round((points / MAX) * 100);
  const gaps = QUESTIONS.filter((q) => (ans[q.id] ?? 2) < 2)
    .map((q) => ({ ...q, severity: (2 - ans[q.id]) * q.weight }))
    .sort((a, b) => b.severity - a.severity);
  const byArea = AREAS.map((a) => {
    const qs = QUESTIONS.filter((q) => q.area === a);
    const max = qs.reduce((s, q) => s + q.weight * 2, 0);
    const got = qs.reduce((s, q) => s + (ans[q.id] ?? 0) * q.weight, 0);
    return { area: a, pct: Math.round((got / max) * 100) };
  });
  const autoGaps = gaps.filter((g) => g.automation !== 'no');
  const b = band(score);
  const q = QUESTIONS[i];
  const stdLabel = standard === 'Both' ? 'ASTM D638 and ISO 527' : standard;

  // The first time all ten are answered, show the analysis before the score.
  React.useEffect(() => { if (done && !scored && !analysing) setAnalysing(true); }, [done, scored, analysing]);

  const choose = (v: number) => {
    setAns((p) => ({ ...p, [q.id]: v }));
    if (i < QUESTIONS.length - 1) setTimeout(() => setI((n) => Math.min(n + 1, QUESTIONS.length - 1)), 160);
  };
  React.useEffect(() => { qRef.current?.focus({ preventScroll: true }); }, [i]);

  return (
    <div className="hc">
      {/* ---- questions ---- */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 20 }}>
          <span style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>I test to</span>
          <div className="lm-seg" role="group" aria-label="Standard you test to">
            {(['ASTM D638', 'ISO 527', 'Both'] as const).map((s) => <button key={s} type="button" aria-pressed={standard === s} onClick={() => setStandard(s)}>{s}</button>)}
          </div>
        </div>
        <div className="hc__progress" aria-hidden="true"><i style={{ width: `${(answered / QUESTIONS.length) * 100}%` }} /></div>
        <div className="hc__q lm-mt-24" key={q.id} ref={qRef} tabIndex={-1} aria-live="polite">
          <div className="lm-fade">
            <div className="hc__qn">Question {i + 1} of {QUESTIONS.length} · {q.area}</div>
            <p className="hc__qt">{q.q}</p>
            <p className="hc__qd">{q.why}</p>
            <div className="hc__answers" role="group" aria-label="Your answer">
              {ANSWERS.map((a) => (
                <button key={a.v} type="button" className="lm-opt" style={{ padding: '16px 18px', alignItems: 'center' }} aria-pressed={ans[q.id] === a.v} onClick={() => choose(a.v)}>
                  <span className="lm-opt__t" style={{ fontSize: 15.5 }}>{a.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="hc__nav">
          <button type="button" className="hc__link" disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>
          <div className="hc__dots" aria-label="Jump to question">
            {QUESTIONS.map((x, n) => (
              <button key={x.id} type="button" aria-label={`Question ${n + 1}`} aria-current={n === i} data-done={ans[x.id] !== undefined} onClick={() => setI(n)}>{n + 1}</button>
            ))}
          </div>
          <button type="button" className="hc__link" disabled={i === QUESTIONS.length - 1} onClick={() => setI(i + 1)}>Next →</button>
        </div>
      </div>

      {/* ---- result ---- */}
      <aside className="lm-panel" aria-live="polite">
        <span className="lm-panel__glow" aria-hidden="true" />
        <div className="lm-kicker lm-kicker--light">Your tensile lab score</div>
        {!(done && scored) ? (
          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 46, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1 }}>{answered}<span style={{ fontSize: 22, color: 'rgba(255,255,255,0.45)' }}> / {QUESTIONS.length}</span></div>
            <p style={{ margin: '12px 0 0', fontSize: 14.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.6)' }}>
              {done ? 'Scoring your answers.' : 'Answer all ten to see your score.'}{done ? '' : ' Each question is one of the ten errors that most often make two labs disagree on the same grade.'}
            </p>
            <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {AREAS.map((a) => {
                const qs = QUESTIONS.filter((x) => x.area === a);
                const n = qs.filter((x) => ans[x.id] !== undefined).length;
                return (
                  <div key={a} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: 'rgba(255,255,255,0.65)' }}>
                    <span>{a}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{n}/{qs.length}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="lm-fade" style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}><Gauge score={score} /></div>
            <div style={{ textAlign: 'center', marginTop: 8 }}>
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{b.label}</div>
              <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.55, color: 'rgba(255,255,255,0.6)' }}>{b.line}</p>
            </div>
            <hr className="lm-rule" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em' }}>{gaps.length}</div><div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>gaps found</div></div>
              <div><div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em' }}>{autoGaps.length}</div><div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>sit in steps automation takes over</div></div>
            </div>
            <hr className="lm-rule" />
            {unlocked ? (
              <div className="lm-fade">
                <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.55)', marginBottom: 14 }}>Score by area</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {byArea.map((a) => (
                    <div key={a.area} style={{ display: 'grid', gridTemplateColumns: '86px 1fr 40px', gap: 10, alignItems: 'center' }}>
                      <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.65)' }}>{a.area}</span>
                      <span style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${Math.max(2, a.pct)}%`, borderRadius: 999, background: '#fff' }} /></span>
                      <b style={{ fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{a.pct}</b>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.04em', color: 'rgba(255,255,255,0.55)', margin: '26px 0 4px' }}>
                  {gaps.length ? 'Your gaps, most costly first' : 'No gaps found'}
                </div>
                <div>
                  {gaps.map((g, n) => (
                    <div className="hc-gap" key={g.id}>
                      <span className={`hc-gap__sev ${g.severity >= 4 ? 'hc-gap__sev--hi' : 'hc-gap__sev--mid'}`}>{n + 1}</span>
                      <div>
                        <p className="hc-gap__t">{g.gap}</p>
                        <p className="hc-gap__fix">{g.fix}</p>
                        <span className="hc-gap__auto">{g.automation === 'yes' ? 'Automatable' : g.automation === 'partly' ? 'Partly automatable' : 'Method fix'}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p style={{ margin: '18px 0 0', fontSize: 13.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.55)' }}>
                  "Automatable" gaps sit in handling, measuring, gripping and data capture, the steps a system like CubeTen takes over. "Method" gaps need a procedure change; automation will not fix them.
                </p>
                <div style={{ marginTop: 20, padding: '16px 18px', borderRadius: 14, background: 'rgba(255,255,255,0.06)', fontSize: 14, lineHeight: 1.55, color: 'rgba(255,255,255,0.75)' }}>
                  Your report is on its way to your inbox. The PDF guide with the full checklist follows the day it is out. Want a second pair of eyes? <a href="/get-a-quote" style={{ color: '#fff', fontWeight: 600 }}>Book a Lab Assessment</a>.
                </div>
              </div>
            ) : (
              <div>
                <div className="lm-lock">
                  <div className="lm-lock__ghost" aria-hidden="true">
                    {['Gap ranked first', 'Gap ranked second', 'Gap ranked third'].map((t) => (
                      <div key={t} className="hc-gap"><span className="hc-gap__sev hc-gap__sev--mid">·</span><div><p className="hc-gap__t">{t}</p><p className="hc-gap__fix">How to fix it, step by step, from the guide.</p><span className="hc-gap__auto">Method fix</span></div></div>
                    ))}
                  </div>
                </div>
                <p style={{ margin: '16px 0 16px', fontSize: 14.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.65)' }}>
                  Unlock your report: score by area, every gap ranked with its fix, which ones automation removes, and the 9-page guide with the pre-test checklist.
                </p>
                <LeadGate asset={ASSET} dark cta="Unlock my report + guide" materials="Plastics"
                  tool={() => ({ standard, score, band: b.label, answers: ans, gaps: gaps.map((g) => g.id) })}
                  onUnlocked={(f) => setBuilding(f)} />
              </div>
            )}
          </div>
        )}
      </aside>
      {analysing && (
        <ThinkingModal
          title="Got all ten. Scoring your lab."
          steps={[
            `Checking your 10 answers against ${stdLabel}`,
            'Weighting each gap by how far it can move your results',
            'Checking which gaps sit in steps automation takes over',
          ]}
          doneLabel="Score ready."
          visual={({ n, stepMs }) => <HealthThinkVisual n={n} stepMs={stepMs} answers={QUESTIONS.map((x) => ans[x.id] ?? 0)} />}
          onDone={() => { setScored(true); setAnalysing(false); }}
        />
      )}
      {building && (
        <ThinkingModal
          title={`Thanks${building.name.trim() ? `, ${building.name.trim().split(/\s+/)[0]}` : ''}. Building your report.`}
          steps={[
            gaps.length ? `Ranking your ${gaps.length} gap${gaps.length === 1 ? '' : 's'}, most costly first` : 'Confirming there are no gaps to rank',
            'Matching each gap to its fix in the guide',
            'Scoring Method, Specimens, Test setup and Data',
            `Sending the guide and checklist to ${recipients(building.email, building.colleagues)}`,
          ]}
          doneLabel="Report ready."
          visual={({ n, stepMs }) => <HealthThinkVisual n={n} stepMs={stepMs} answers={QUESTIONS.map((x) => ans[x.id] ?? 0)} ranked={gaps.map((g) => QUESTIONS.findIndex((x) => x.id === g.id))} />}
          onDone={() => { setUnlocked(true); setBuilding(null); }}
        />
      )}
    </div>
  );
}
