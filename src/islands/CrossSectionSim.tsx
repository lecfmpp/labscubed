/* CrossSectionSim — "what does a nominal dimension cost you?". Free (ungated)
   tool on the plastics guide page. Pure arithmetic, no material data:
   stress = force / (width × thickness), so reporting with nominal dimensions
   when the specimen is really w′ × t′ scales every stress and the modulus by
   (w′·t′)/(w·t). The specimen is drawn by the design system's Sample
   component (dimensioned treatment); it never moves, only the numbers do. */
import React from 'react';
import { getSample, Sample } from '../lib/samples';

const SPECS = [
  { id: 'astm-d638-i', label: 'ASTM D638 Type I', t: 3.2 },
  { id: 'iso-527-1a', label: 'ISO 527-2 Type 1A', t: 4.0 },
] as const;

const f2 = (n: number) => n.toFixed(2);
const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`;

export default function CrossSectionSim() {
  const [which, setWhich] = React.useState(0);
  const spec = SPECS[which];
  const s = getSample(spec.id);
  const wNom = s.geom.W as number;
  const tNom = spec.t;
  const [dt, setDt] = React.useState(-0.1);
  const [dw, setDw] = React.useState(0.05);
  const tAct = tNom + dt, wAct = wNom + dw;
  // Reported (nominal-area) stress relative to true (measured-area) stress.
  const err = ((wAct * tAct) / (wNom * tNom) - 1) * 100;
  const sev = Math.abs(err) < 0.05 ? 'No error: nominal matches the real specimen' : err < 0 ? 'Every stress value reads low' : 'Every stress value reads high';
  const fill = (v: number, lo: number, hi: number) => `${((v - lo) / (hi - lo)) * 100}%`;

  return (
    <div className="xs">
      <div>
        <div className="lm-seg" role="group" aria-label="Specimen">
          {SPECS.map((x, n) => <button key={x.id} type="button" aria-pressed={which === n} onClick={() => setWhich(n)}>{x.label}</button>)}
        </div>
        <div className="lm-card lm-mt-24" style={{ padding: 28 }}>
          <Sample spec={s} callouts style={{ maxWidth: '100%' }} />
        </div>
        <div className="xs__rows lm-mt-32">
          <div className="xs__row">
            <label htmlFor="xs-t"><span>Real thickness vs nominal {f2(tNom)} mm</span><b>{f2(tAct)} mm</b></label>
            <input id="xs-t" className="lm-range" type="range" min={-0.3} max={0.3} step={0.01} value={dt} style={{ ['--fill' as any]: fill(dt, -0.3, 0.3) }} onChange={(e) => setDt(+e.target.value)} />
          </div>
          <div className="xs__row">
            <label htmlFor="xs-w"><span>Real width vs nominal {f2(wNom)} mm</span><b>{f2(wAct)} mm</b></label>
            <input id="xs-w" className="lm-range" type="range" min={-0.2} max={0.2} step={0.01} value={dw} style={{ ['--fill' as any]: fill(dw, -0.2, 0.2) }} onChange={(e) => setDw(+e.target.value)} />
          </div>
        </div>
      </div>
      <div className="lm-panel" aria-live="polite">
        <span className="lm-panel__glow" aria-hidden="true" />
        <div className="lm-kicker lm-kicker--light">If you report with nominal dimensions</div>
        <div style={{ marginTop: 16, fontSize: 15, color: 'rgba(255,255,255,0.7)' }}>Tensile strength and modulus are off by</div>
        <div className="lm-big" style={{ marginTop: 10 }}>{pct(err)}</div>
        <div style={{ marginTop: 12, fontSize: 15, fontWeight: 600 }}>{sev}</div>
        <hr className="lm-rule" />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, fontSize: 13.5, color: 'rgba(255,255,255,0.6)' }}>
          <div>Nominal area<br /><b style={{ color: '#fff', fontSize: 20 }}>{f2(wNom * tNom)} mm²</b></div>
          <div>Real area<br /><b style={{ color: '#fff', fontSize: 20 }}>{f2(wAct * tAct)} mm²</b></div>
        </div>
        <p style={{ margin: '22px 0 0', fontSize: 13.5, lineHeight: 1.55, color: 'rgba(255,255,255,0.55)' }}>
          Stress is force divided by the measured cross-section, so the error carries straight into every stress value and into the modulus. Elongation is not affected. That is why the guide says to measure every specimen rather than trust the mould drawing.
        </p>
      </div>
    </div>
  );
}
