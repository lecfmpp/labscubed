/* GuideGate — "just send me the guide" form for visitors who skip the Lab
   Health Check. Same asset and endpoint as the check's unlock, so a visitor
   who unlocks one is not asked again by the other on this browser. */
import React from 'react';
import { wasUnlocked } from '../lib/leadCapture';
import LeadGate from '../components/leadmagnet/LeadGate';

const ASSET = 'plastics-tensile-guide';

export default function GuideGate({ after = 'Meanwhile, score your own process with the Lab Health Check above: it takes two minutes.' }: { after?: string }) {
  const [done, setDone] = React.useState<string | null>(null);
  React.useEffect(() => { const w = wasUnlocked(ASSET); if (w) setDone(w.email || ''); }, []);
  if (done !== null) {
    return (
      <div className="lm-fade" role="status" style={{ display: 'flex', gap: 14, alignItems: 'flex-start', padding: '20px 22px', borderRadius: 16, background: 'var(--lc-gray-100)' }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flex: 'none', marginTop: 1 }} aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--lc-ink)" /><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--lc-ink)' }}>
          <b>{done ? `The PDF is on its way to ${done}.` : 'The PDF is on its way to your inbox.'}</b><br />
          <span style={{ color: 'var(--text-muted)' }}>{after.startsWith('Check') ? after : `If it does not arrive in a few minutes, check your spam folder. ${after}`}</span>
        </div>
      </div>
    );
  }
  return (
    <LeadGate asset={ASSET} cta="Send me the PDF" materials="Plastics" tool={() => ({ via: 'guide-form' })} onUnlocked={(f) => setDone(f.email)} />
  );
}
