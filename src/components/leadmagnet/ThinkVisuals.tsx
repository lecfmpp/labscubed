/* Live drawings for ThinkingModal. Both draw the visitor's own numbers, never
   placeholder data, so what the visitor watches being built is their result.
   Motion is CSS transitions keyed to the step count; under
   prefers-reduced-motion the transitions are off and the final state shows. */
import React from 'react';

/* ROI: the two daily-hours bars fill in, then the 60-month cash line is
   traced from the investment up through zero, and the break-even point lands. */
export function RoiThinkVisual({ n, stepMs, manualH, autoH, series, payback }: {
  n: number; stepMs: number; manualH: number; autoH: number;
  series: { month: number; cumulative: number }[]; payback: number;
}) {
  const W = 456, barMax = Math.max(8, manualH);
  const bw = (h: number) => Math.max(3, (h / barMax) * (W - 92));
  const top = 62, H = 110, y0 = top + 8;
  const ys = series.map((p) => p.cumulative);
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys);
  const sx = (m: number) => (m / 60) * W;
  const sy = (v: number) => y0 + (1 - (v - lo) / (hi - lo || 1)) * (H - 16);
  const d = series.map((p, k) => `${k ? 'L' : 'M'}${sx(p.month).toFixed(1)},${sy(p.cumulative).toFixed(1)}`).join('');
  const be = Number.isFinite(payback) && payback <= 60;
  const t = (ms: number) => ({ transition: `all ${ms}ms cubic-bezier(.2,.7,.2,1)` });
  return (
    <svg viewBox={`0 0 ${W} ${top + H + 8}`} width="100%" className="lm-tv">
      <text x="0" y="12" className="lm-tv__l">Manual</text>
      <rect x="92" y="2" height="12" rx="6" fill="rgba(255,255,255,0.3)" width={n >= 1 ? bw(manualH) : 0} style={t(stepMs * 1.2)} />
      <text x="0" y="34" className="lm-tv__l">Automated</text>
      <rect x="92" y="24" height="12" rx="6" fill="#fff" width={n >= 2 ? bw(autoH) : 0} style={t(stepMs * 1.2)} />
      <line x1={92 + bw(8)} x2={92 + bw(8)} y1="0" y2="40" stroke="rgba(255,255,255,0.35)" strokeDasharray="3 3" />
      <text x={92 + bw(8) - 4} y="52" textAnchor="end" className="lm-tv__s">8 h shift</text>
      <line x1="0" x2={W} y1={sy(0)} y2={sy(0)} stroke="rgba(255,255,255,0.18)" style={{ opacity: n >= 3 ? 1 : 0, transition: 'opacity .3s' }} />
      <path d={d} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" pathLength={1}
        strokeDasharray="1" strokeDashoffset={n >= 3 ? 0 : 1} style={{ transition: `stroke-dashoffset ${stepMs * 2.6}ms ease-in-out` }} />
      {be && (
        <g style={{ opacity: n >= 6 ? 1 : 0, transform: n >= 6 ? 'none' : 'scale(.4)', transformOrigin: `${sx(payback)}px ${sy(0)}px`, transformBox: 'view-box' as any, ...t(stepMs * 0.6) }}>
          <circle cx={sx(payback)} cy={sy(0)} r="11" fill="rgba(255,255,255,0.15)" />
          <circle cx={sx(payback)} cy={sy(0)} r="5" fill="#fff" />
          <text x={Math.min(Math.max(sx(payback), 60), W - 60)} y={sy(0) + 26} textAnchor="middle" className="lm-tv__b">Break-even, month {Math.ceil(payback)}</text>
        </g>
      )}
    </svg>
  );
}

/* Health Check: one cell per question. A scan line sweeps the row and each
   cell settles on the visitor's answer: solid = always, half = sometimes,
   outline = not yet. On the report pass the gaps are lifted out in rank order. */
export function HealthThinkVisual({ n, stepMs, answers, ranked }: {
  n: number; stepMs: number; answers: number[]; ranked?: number[];
}) {
  const scanned = n >= 1;
  return (
    <div className="lm-hv" style={{ ['--d' as any]: `${stepMs}ms` }}>
      <div className="lm-hv__row" data-scan={scanned}>
        {answers.map((a, k) => {
          const rank = ranked ? ranked.indexOf(k) : -1;
          const lifted = ranked && n >= 1 && rank >= 0;
          return (
            <span key={k} className="lm-hv__c" data-a={scanned ? a : 'x'} data-lift={lifted || undefined}
              style={{ transitionDelay: `${k * 70}ms` }}>
              {ranked ? (lifted ? rank + 1 : '') : k + 1}
            </span>
          );
        })}
        <i className="lm-hv__scan" />
      </div>
      <div className="lm-hv__key"><span data-a="2" />Always<span data-a="1" />Sometimes<span data-a="0" />Not yet{ranked && <em>Numbers: your gaps, most costly first</em>}</div>
    </div>
  );
}
