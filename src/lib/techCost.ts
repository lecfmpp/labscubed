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
  { iso2: 'CA', country: "Canada", usd: 52000, basis: "Median wage of chemical technologists and technicians (NOC 22100) CA$30.24/h \u00d7 2,080 h (Job Bank, 2024\u201325) \u00d7 1.153 employer costs (Statistics Canada 36-10-0221, 2025), at CA$1.397 per US$ (Federal Reserve G.5A, 2025).", urls: ["https://www.jobbank.gc.ca/marketreport/wages-occupation/2929/ca", "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3610022101", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'GB', country: "United Kingdom", usd: 48000, basis: "Median full-time pay of laboratory technicians (SOC 3111) \u00a329,334 (ONS ASHE, April 2026 provisional) \u00d7 1.232 employer costs (ONS national accounts 2025), at US$1.319 per \u00a3 (Federal Reserve G.5A, 2025).", urls: ["https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14", "https://www.ons.gov.uk/economy/grossdomesticproductgdp/timeseries/royk/ukea", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'DE', country: "Germany", usd: 68000, basis: "Chemielaborant/in \u20ac3,870 a month \u00d7 12 (WSI-Lohnspiegel survey, 2025; excludes holiday and Christmas pay) \u00d7 1.304 non-wage labour costs (Eurostat lc_lci_lev, 2025), at US$1.131 per \u20ac (Federal Reserve G.5A, 2025).", urls: ["https://www.wsi.de/fpdf/HBS-009145/ap_lohnspiegel_chemielaborant_innen.pdf", "https://ec.europa.eu/eurostat/databrowser/view/lc_lci_lev/default/table?lang=en", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'FR', country: "France", usd: 72000, basis: "Mean pay of technicians and associate professionals (ISCO group 3) \u20ac39,272 (Eurostat SES 2022), uprated to 2025 with the Eurostat labour cost index, \u00d7 1.477 non-wage labour costs (Eurostat lc_lci_lev, 2025), at US$1.131 per \u20ac. Broad occupation group.", urls: ["https://ec.europa.eu/eurostat/databrowser/view/earn_ses22_28/default/table?lang=en", "https://ec.europa.eu/eurostat/databrowser/view/lc_lci_lev/default/table?lang=en", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'IT', country: "Italy", usd: 73000, basis: "Mean pay of technicians and associate professionals (ISCO group 3) \u20ac42,419 (Eurostat SES 2022), uprated to 2025, \u00d7 1.391 non-wage labour costs (Eurostat lc_lci_lev, 2025), at US$1.131 per \u20ac. Broad occupation group.", urls: ["https://ec.europa.eu/eurostat/databrowser/view/earn_ses22_28/default/table?lang=en", "https://ec.europa.eu/eurostat/databrowser/view/lc_lci_lev/default/table?lang=en", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'ES', country: "Spain", usd: 61000, basis: "Mean pay of technicians and associate professionals (ISCO group 3) \u20ac35,163 (Eurostat SES 2022), uprated to 2025, \u00d7 1.354 non-wage labour costs (Eurostat lc_lci_lev, 2025), at US$1.131 per \u20ac. Broad occupation group.", urls: ["https://ec.europa.eu/eurostat/databrowser/view/earn_ses22_28/default/table?lang=en", "https://ec.europa.eu/eurostat/databrowser/view/lc_lci_lev/default/table?lang=en", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'NL', country: "Netherlands", usd: 97000, basis: "Mean pay of technicians and associate professionals (ISCO group 3) \u20ac54,712 (Eurostat SES 2022), uprated to 2025, \u00d7 1.320 non-wage labour costs (Eurostat lc_lci_lev, 2025), at US$1.131 per \u20ac. Broad occupation group.", urls: ["https://ec.europa.eu/eurostat/databrowser/view/earn_ses22_28/default/table?lang=en", "https://ec.europa.eu/eurostat/databrowser/view/lc_lci_lev/default/table?lang=en", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'JP', country: "Japan", usd: 52000, basis: "Mean pay of chemical technicians and engineers \u00a56.42M a year incl. bonus (MHLW wage census 2025) \u00d7 1.219 non-wage labour costs (MHLW General Survey on Working Conditions 2021), at \u00a5149.6 per US$ (Federal Reserve G.5A, 2025).", urls: ["https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040421116&fileKind=4", "https://www.mhlw.go.jp/toukei/itiran/roudou/jikan/syurou/21/dl/gaiyou03.pdf", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
  { iso2: 'KR', country: "South Korea", usd: 49000, basis: "Mean pay of professionals and related workers \u20a955.7M a year (Ministry of Employment and Labour via ILOSTAT, 2022) \u00d7 1.262 total labour cost over direct pay (Ministry of Employment and Labour survey, 2025, as reported), at \u20a91,421 per US$ (Federal Reserve G.5A, 2025). Broad occupation group.", urls: ["https://rplumber.ilo.org/data/indicator/?id=EAR_EMTA_SEX_OCU_NB_A&ref_area=KOR&sex=SEX_T&type=label&format=.csv", "https://magazine.hankyung.com/business/article/202609304903b", "https://www.federalreserve.gov/releases/g5a/20260105/"] },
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
