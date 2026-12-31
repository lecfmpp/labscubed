/* Where a visitor came from. Recorded on every page (Base.astro) and sent with
   the quote request.

   - first touch: the `lc_first_touch` cookie (90 days), shared with the gated
     asset forms. A later tagged link replaces an untagged first touch.
   - this visit: UTMs or an external referrer seen in this tab session, so the
     link that brought someone back wins over an older first touch.
   `referrer` is only ever an external site, never one of our own pages. */
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const COOKIE = 'lc_first_touch';
const VISIT = 'lc_visit';
const OWN_HOST = /(^|\.)labscubed\.(com|ca)$/i;

type Touch = Record<string, string>;

const tagged = (t: Touch) => UTM_KEYS.some((k) => t[k]);

function externalReferrer(): string {
  try {
    const host = new URL(document.referrer).hostname;
    return host === location.hostname || OWN_HOST.test(host) ? '' : document.referrer;
  } catch { return ''; }
}

function thisPage(): Touch {
  const p = new URLSearchParams(location.search);
  const t: Touch = {};
  UTM_KEYS.forEach((k) => { const v = p.get(k); if (v) t[k] = v.slice(0, 200); });
  return { ...t, landing_page: location.pathname, referrer: externalReferrer().slice(0, 500), ts: new Date().toISOString() };
}

function readCookie(): Touch | null {
  try {
    const m = document.cookie.match('(^|;)\\s*' + COOKIE + '\\s*=\\s*([^;]+)');
    return m ? JSON.parse(decodeURIComponent(m[2])) : null;
  } catch { return null; }
}

function readVisit(): Touch | null {
  try { return JSON.parse(sessionStorage.getItem(VISIT) || 'null'); } catch { return null; }
}

export function captureAttribution(): void {
  const now = thisPage();
  const first = readCookie();
  if (!first || (tagged(now) && !tagged(first))) {
    document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(now))};path=/;max-age=${60 * 60 * 24 * 90};SameSite=Lax`;
  }
  if (tagged(now) || now.referrer) {
    try { sessionStorage.setItem(VISIT, JSON.stringify(now)); } catch { /* storage blocked */ }
  }
}

/** The fields a form posts: this visit's source if it has one, else the first touch. */
export function attribution(): Touch {
  const t = readVisit() || readCookie() || thisPage();
  const out: Touch = {};
  UTM_KEYS.forEach((k) => { out[k] = t[k] || ''; });
  // Cookies written by the older form scripts may hold one of our own pages.
  let ref = t.referrer || '';
  try { if (OWN_HOST.test(new URL(ref).hostname)) ref = ''; } catch { ref = ''; }
  return { ...out, referrer: ref, landing_page: t.landing_page || location.pathname };
}
