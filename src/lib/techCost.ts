/* Technician cost by country — the ROI calculator no longer asks for it. The page
   estimates the fully loaded yearly cost of one full-time testing technician
   (gross pay × employer on-costs, in USD) from the visitor's country, and the
   Sources table on the page lists every figure below with its public URL.

   Country comes from /api/geo (netlify/edge-functions/geo.ts, the request IP's
   country code); if that fails, from the browser time zone; otherwise the US
   figure is used and labelled as such. The visitor can switch country. */

export interface TechCost {
  iso2: string;
  country: string;
  /** Fully loaded yearly cost, USD, rounded to $1,000. */
  usd: number;
  /** One line for the Sources table: occupation, year, uplift and rate used. */
  basis: string;
  urls: string[];
}

export const TECH_COSTS: TechCost[] = [
  { iso2: 'US', country: 'United States', usd: 86000, basis: 'Median wage of chemical technicians $60,390 (BLS, May 2025) ÷ 0.700, the wage share of employer compensation costs in private industry (BLS ECEC, June 2026).', urls: ['https://www.bls.gov/ooh/life-physical-and-social-science/chemical-technicians.htm', 'https://www.bls.gov/news.release/ecec.htm'] },
  /*__TABLE__*/
];

export const FALLBACK_ISO = 'US';

export const techCostFor = (iso?: string | null): TechCost =>
  TECH_COSTS.find((c) => c.iso2 === (iso || '').toUpperCase()) ?? TECH_COSTS.find((c) => c.iso2 === FALLBACK_ISO)!;

export const hasTechCost = (iso?: string | null) => !!iso && TECH_COSTS.some((c) => c.iso2 === iso.toUpperCase());

/** Rough country from the browser's IANA time zone, used only if /api/geo fails. */
const TZ_COUNTRY: [RegExp, string][] = [
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton)/, 'CA'],
  [/^America\/(Mexico_City|Monterrey|Tijuana|Cancun|Merida|Chihuahua|Hermosillo|Mazatlan)/, 'MX'],
  [/^America\/(Sao_Paulo|Fortaleza|Recife|Bahia|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Araguaina|Maceio)/, 'BR'],
  [/^(America\/|US\/|Pacific\/Honolulu)/, 'US'],
  [/^Europe\/London/, 'GB'], [/^Europe\/Berlin/, 'DE'], [/^Europe\/Paris/, 'FR'], [/^Europe\/Rome/, 'IT'],
  [/^Europe\/Madrid/, 'ES'], [/^Europe\/Amsterdam/, 'NL'], [/^Asia\/Tokyo/, 'JP'], [/^Asia\/Seoul/, 'KR'],
  [/^Asia\/(Shanghai|Chongqing|Harbin|Urumqi)/, 'CN'], [/^Asia\/(Kolkata|Calcutta)/, 'IN'],
];

export function countryFromTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return TZ_COUNTRY.find(([re]) => re.test(tz))?.[1] ?? null;
  } catch { return null; }
}

/** Visitor's country: /api/geo first, then the time zone. Resolves to an ISO code or null. */
export async function detectCountry(): Promise<string | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const res = await fetch('/api/geo', { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (res.ok) {
      const { country } = await res.json();
      if (typeof country === 'string' && country) return country.toUpperCase();
    }
  } catch { /* fall through */ }
  return countryFromTimeZone();
}
