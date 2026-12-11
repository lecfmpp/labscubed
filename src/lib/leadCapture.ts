/* Lead capture for the interactive lead magnets (ROI calculator, plastics
   tensile guide + Lab Health Check). Posts to the same `download-request`
   Supabase edge function as the white paper and brochure forms, so the lead is
   logged in webform_leads, tagged in Resend and announced to info@ exactly like
   every other gated asset on the site.

   `asset` is "roi-calculator" or "plastics-tensile-guide". The `tool` object
   carries what the visitor entered and the result they unlocked, so sales sees
   the lab's numbers with the lead. The function stores it once it knows these
   two assets (portal repo, supabase/functions/download-request); until then it
   is ignored and the lead is still logged.

   Unlocking: the visitor gets the full result as soon as the lead is stored.
   The function inserts the lead BEFORE it tries to e-mail an attachment, so a
   502 (lead stored, e-mail failed) still unlocks; only invalid input (400), a
   personal e-mail (422) or a network error keep the result locked. */
import { track } from './track';

const ENDPOINT = 'https://grozewxrymeiruhggcdy.supabase.co/functions/v1/download-request';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const COOKIE = 'lc_first_touch';

export function firstTouch(): Record<string, string> {
  let s: Record<string, string> = {};
  try {
    const m = document.cookie.match('(^|;)\\s*' + COOKIE + '\\s*=\\s*([^;]+)');
    s = JSON.parse(m ? decodeURIComponent(m.pop() as string) : '{}') || {};
  } catch { s = {}; }
  if (!UTM_KEYS.some((k) => s[k])) {
    const p = new URLSearchParams(location.search);
    const cur: Record<string, string> = {};
    UTM_KEYS.forEach((k) => { const v = p.get(k); if (v) cur[k] = v; });
    if (Object.keys(cur).length) {
      Object.assign(cur, { landing_page: location.pathname, referrer: document.referrer || '', ts: new Date().toISOString() });
      document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(cur))};path=/;max-age=${60 * 60 * 24 * 90};SameSite=Lax`;
      s = cur;
    }
  }
  return s;
}

export interface LeadFields {
  name: string; email: string; company: string; role: string; volume?: string; materials?: string;
  /** Work emails the visitor asked us to send a copy of the report to. Report only: not leads, not added to marketing lists. */
  colleagues?: string[];
}

export type SubmitOutcome = 'ok' | 'work-email' | 'error';

export async function submitLead(asset: string, f: LeadFields, tool: Record<string, unknown>): Promise<SubmitOutcome> {
  const ft = firstTouch();
  const body = {
    email: f.email.trim(), name: f.name.trim(), company: f.company.trim(), role: f.role,
    volume: f.volume || '', materials: f.materials || '',
    asset, origin: 'astro-site', source: location.pathname, tool,
    share_with: (f.colleagues || []).map((e) => e.trim().toLowerCase()).filter(Boolean).slice(0, 3),
    utm_source: ft.utm_source || '', utm_medium: ft.utm_medium || '', utm_campaign: ft.utm_campaign || '',
    utm_content: ft.utm_content || '', utm_term: ft.utm_term || '',
    referrer: ft.referrer || document.referrer || '',
    landing_page: ft.landing_page || location.pathname,
  };
  try {
    const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 422) return 'work-email';
    if (r.ok || r.status === 502) {
      track('generate_lead', { form: asset, asset, shared: body.share_with.length });
      try { localStorage.setItem(unlockKey(asset), JSON.stringify({ at: Date.now(), name: body.name, email: body.email })); } catch { /* private mode */ }
      return 'ok';
    }
    return 'error';
  } catch {
    return 'error';
  }
}

export const unlockKey = (asset: string) => `lc_unlocked_${asset}`;

/** A visitor who already unlocked this asset on this browser is not asked again. */
export function wasUnlocked(asset: string): { name?: string; email?: string } | null {
  try { const v = localStorage.getItem(unlockKey(asset)); return v ? JSON.parse(v) : null; } catch { return null; }
}
