/* LeadGate — the unlock form shared by the two interactive lead magnets.
   Same visual language as WhitePaperForm (pill CTA in brand teal, 10px inputs,
   dark and light variants) but one step: four fields are the most we ask for
   before showing a result the visitor has already worked for. */
import React from 'react';
import { submitLead, type LeadFields } from '../../lib/leadCapture';

const ROLES = ['Lab Manager', 'Quality Director', 'R&D Engineer', 'Test Technician', 'VP Operations', 'Plant Manager', 'Other'];

interface Props {
  asset: string;
  cta: string;
  dark?: boolean;
  /** What the visitor entered and saw; sent with the lead. */
  tool: () => Record<string, unknown>;
  volume?: string;
  materials?: string;
  onUnlocked: (f: LeadFields) => void;
  note?: string;
}

export default function LeadGate({ asset, cta, dark, tool, volume, materials, onUnlocked, note }: Props) {
  const [f, setF] = React.useState<LeadFields>({ name: '', email: '', company: '', role: '' });
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [share, setShare] = React.useState(false);
  const [mates, setMates] = React.useState<string[]>(['']);
  const set = (k: keyof LeadFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const own = f.email.trim().toLowerCase();
    const colleagues = share ? [...new Set(mates.map((m) => m.trim().toLowerCase()).filter((m) => m && m !== own))] : [];
    setBusy(true); setErr('');
    const full = { ...f, volume, materials, colleagues };
    const out = await submitLead(asset, full, tool());
    setBusy(false);
    if (out === 'ok') onUnlocked(full);
    else setErr(out === 'work-email' ? 'Please use your work email.' : 'Something went wrong. Please try again.');
  }

  return (
    <form className={`lg ${dark ? 'lg--dark' : ''}`} onSubmit={onSubmit}>
      <div className="lg__grid">
        <label className="lg__field"><span>Full name</span><input required autoComplete="name" placeholder="Jane Doe" value={f.name} onChange={set('name')} /></label>
        <label className="lg__field"><span>Work email</span><input required type="email" autoComplete="email" placeholder="jane@company.com" value={f.email} onChange={set('email')} /></label>
        <label className="lg__field"><span>Company</span><input required autoComplete="organization" placeholder="Company Inc." value={f.company} onChange={set('company')} /></label>
        <label className="lg__field"><span>Role</span>
          <select required value={f.role} onChange={set('role')}>
            <option value="" disabled>Select role</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
      </div>
      <div className="lg__share">
        <label className="lg__check">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span>Also send a copy to a colleague, such as the person who signs off on lab equipment</span>
        </label>
        {share && (
          <div className="lg__mates lm-fade">
            {mates.map((m, k) => (
              <label key={k} className="lg__field">
                <span className="lm-sr">Colleague work email {k + 1}</span>
                <input type="email" autoComplete="off" placeholder="colleague@company.com" value={m}
                  onChange={(e) => setMates((p) => p.map((x, j) => (j === k ? e.target.value : x)))} />
              </label>
            ))}
            {mates.length < 3 && (
              <button type="button" className="lg__add" onClick={() => setMates((p) => [...p, ''])}>+ Add another colleague</button>
            )}
            <p className="lg__note">They get the report once, with your name on it. We do not add them to any mailing list.</p>
          </div>
        )}
      </div>
      {err && <div className="lg__err" role="alert">{err}</div>}
      <button type="submit" className="lg__btn" disabled={busy}>
        {busy ? 'Unlocking…' : cta}
        {!busy && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </button>
      <p className="lg__note">{note || 'Work email only. No spam: we use it to send you this result and the related guide.'}</p>
    </form>
  );
}
