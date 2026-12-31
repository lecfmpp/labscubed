// Webinar registration endpoint.
//
// This is a plain Netlify Function rather than an Astro API route on purpose:
// the site is built `output: 'static'`, and public/_redirects proxies every
// non-file path to the Webflow site. A function keeps the Astro build
// untouched, and the /api/webinar/register rule in _redirects (which sits
// ABOVE the catch-all) is what stops the POST being handed to Webflow.
//
// A registration goes to two places:
//   1. Resend  — a per-webinar segment, for sending.
//   2. Supabase — public.webinar_registrations, tagged with the webinar slug,
//                 as the durable record.
//
// Supabase is written LAST and always, including when Resend failed, so the
// registration survives a marketing-tool outage and the failure is visible in
// the row rather than only in the logs. Neither sync can cost us a signup: the
// visitor gets a 200 as long as their input was valid.

import { REPLAY_VIDEOS } from '../lib/replay-videos.mjs';

const REQUIRED = ['name', 'email', 'company', 'website', 'role', 'industry', 'volume', 'location'];
const LEAD_ONLY_REQUIRED = ['name', 'email', 'company'];
// The replay gate asks for first name, last name and work email only.
const UNLOCK_REQUIRED = ['name', 'email'];
// Free mailboxes are not a company email. The form checks the same list.
const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail|gmx|mail|yandex|qq|163)\./i;

// Per-webinar routing. The client posts webinar_slug; this map decides which
// Resend segment the registrant joins. Adding a webinar means creating a Resend
// segment and adding one line here — the Supabase tagging follows from the slug
// automatically.
//
// An unknown slug is rejected rather than defaulted, so a typo cannot quietly
// file registrants under the wrong webinar.
//
// `welcomeEvent` (optional) is a Resend event sent after the contact is filed.
// It starts the Resend automation that emails the registration confirmation;
// the name must match that automation's trigger step.
const WEBINARS = {
  // leadOnly: SPE hosts the real registration, so we only collect name, email
  // and company here and the visitor is sent on to SPE's page. No welcomeEvent
  // any more (it was 'spe2026_registered'): a "you're registered" email would be
  // untrue until they finish on SPE's site.
  // replaySegmentId: where the replay-gate form (`unlock`) files people, kept
  // apart from the registrants above. Resend segment "Webinar: SPE Replay".
  'spe-oct-2026': { segmentId: 'd7b053f5-67b3-4747-807e-1e8db27c45a1', replaySegmentId: '9bfd5925-a699-4c6b-a46f-5275e4b24992', leadOnly: true },
  'automation-ai-nov-2026': { segmentId: 'ca2a167f-e3c6-483b-90f0-8590d69ad2a1', welcomeEvent: 'ai_webinar_dec2026_registered' },
  // Invitation-only technical webinar (Dec 2, 2026), unlisted. Segment "Webinar: Rethinking Plastics Testing 2026".
  'plastics-testing-dec-2026': { segmentId: 'fc080aa9-cbf1-4095-a4e1-59e155950d6a', welcomeEvent: 'plastics_testing_registered' },
  // January 2027 webinar (unlisted until title and date are final). Segment "Webinar: Test Lab Automation Jan 2027".
  // No welcomeEvent yet: there is no confirmation automation until the date is set.
  'test-lab-automation-jan-2027': { segmentId: '81ece7bd-162f-4309-a93b-37c091d346eb' },
  // Tradeshow demo bookings, not a webinar — same funnel, its own list.
  'gps-sep-2026': { segmentId: '316f18d8-86ba-459f-817a-67cd921e4e2d', kind: 'tradeshow' },
  'ami-nov-2026': { segmentId: '2328d784-cde6-4473-b394-bb9b2ed27088', kind: 'tradeshow', leadOnly: true },
  'spe-polyolefins-feb-2027': { segmentId: '28eec7b8-a9b8-417e-8600-dc15c11d9c70', kind: 'tradeshow', leadOnly: true },
  'npe-may-2027': { segmentId: 'db1f36b0-627e-4db7-98d5-92bc8367c853', kind: 'tradeshow' },
  // Partner funnels (Global Instrumentation Services): clones of the two
  // webinars above, in their own segments. Deliberately no welcomeEvent, so our
  // own confirmation automation never emails a partner's registrants.
  'gis-spe-oct-2026': { segmentId: '44e1c35e-5bda-4852-b1aa-db484fe5d097', leadOnly: true },
  'gis-ai-nov-2026': { segmentId: 'bb2e4741-c7b9-437c-a7a5-aa25638206b0' },
};

const DEFAULT_SLUG = 'spe-oct-2026';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export default async (request) => {
  if (request.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json(400, { error: 'Invalid JSON body' });
  }

  const slug = data.webinar_slug || DEFAULT_SLUG;
  const webinar = WEBINARS[slug];
  if (!webinar) {
    console.error('Unknown webinar slug:', slug);
    return json(400, { error: `Unknown webinar: ${slug}` });
  }

  // Replay gate: a visitor on a post-webinar page trades name + company email
  // for the recording. Only slugs with a recording id can be unlocked.
  const videoId = data.unlock ? REPLAY_VIDEOS[slug] || null : null;
  if (data.unlock) {
    if (!videoId) return json(404, { error: 'No replay is available for this webinar' });
    if (FREE_MAIL.test(String(data.email || ''))) {
      return json(400, { error: 'Please use your company email address' });
    }
  }

  for (const field of data.unlock ? UNLOCK_REQUIRED : webinar.leadOnly ? LEAD_ONLY_REQUIRED : REQUIRED) {
    if (!data[field]) {
      return json(400, { error: `Missing required field: ${field}` });
    }
  }

  console.log('Webinar registration:', {
    email: data.email,
    company: data.company || null,
    webinar: slug,
  });

  let resendSynced = false;
  let syncError = null;

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      await addToResend(data, resendKey, (data.unlock && webinar.replaySegmentId) || webinar.segmentId, webinar.leadOnly);
      resendSynced = true;
      // After the contact exists, so the automation can resolve it by email.
      // A failure here lands in sync_error with resend_synced still true, which
      // is how a missing confirmation shows up in the row.
      if (webinar.welcomeEvent) {
        await sendResendEvent(data.email, webinar.welcomeEvent, resendKey);
      }
    } catch (error) {
      syncError = String(error);
      console.error('Resend sync failed:', syncError);
    }
  } else {
    // Name-only diagnostic (never values), so a misconfigured Netlify variable
    // is visible in the stored row instead of needing another deploy to find.
    const visible = Object.keys(process.env)
      .filter((k) => /RESEND|SUPABASE|WEBINAR/i.test(k))
      .sort()
      .join(',');
    syncError = `RESEND_API_KEY not set (visible: ${visible || 'none'})`;
    console.log(syncError);
  }

  let stored = false;
  try {
    stored = await recordInSupabase(data, slug, webinar.kind || 'webinar', resendSynced, syncError);
  } catch (error) {
    // Both destinations are down. Log the whole payload as the last resort so
    // the registration can be replayed by hand rather than lost.
    console.error('Supabase write failed:', error, JSON.stringify(data));
  }

  return json(200, { success: true, synced: resendSynced, stored, ...(videoId ? { videoId } : {}) });
};

async function addToResend(data, apiKey, segmentId, leadOnly) {
  const [firstName, ...rest] = data.name.trim().split(/\s+/);
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  // POST /contacts upserts on email — a repeat registrant returns the same
  // contact id rather than erroring, so this is safe to call every time.
  // A lead-only form has no details to send. The upsert would overwrite an
  // existing contact's properties with blanks, so only send what we have.
  const properties = leadOnly
    ? { ...(data.company ? { company_name: data.company } : {}), added_to_list_on: new Date().toISOString().slice(0, 10) }
    : {
        company_name: data.company,
        company_website: data.website,
        job_title: data.role,
        industry: data.industry,
        test_volume: data.volume,
        lab_location: data.location,
        // Optional on the form, so it can legitimately be empty.
        materials_tested: data.materials || '',
        // Optional on the form; empty is a real answer, not a failure.
        // The key is phone_number because that property already exists on the
        // audience (from the HubSpot import) — inventing a `phone` key makes
        // Resend reject the whole contact with 422 "properties do not exist",
        // which also costs the segment membership.
        phone_number: data.phone || '',
        added_to_list_on: new Date().toISOString().slice(0, 10),
      };

  const contact = await fetch('https://api.resend.com/contacts', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email: data.email,
      first_name: firstName,
      last_name: rest.join(' '),
      unsubscribed: false,
      properties,
    }),
  });

  if (!contact.ok) {
    throw new Error(`Resend contact ${contact.status}: ${await contact.text()}`);
  }

  // Segment membership is a separate call: passing `segments` on the upsert
  // above does not attach them (verified against the live API).
  const segment = await fetch(
    `https://api.resend.com/contacts/${encodeURIComponent(data.email)}/segments/${segmentId}`,
    { method: 'POST', headers },
  );

  if (!segment.ok) {
    throw new Error(`Resend segment ${segment.status}: ${await segment.text()}`);
  }

  return contact.json();
}

async function sendResendEvent(email, event, apiKey) {
  const response = await fetch('https://api.resend.com/events/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ event, email }),
  });

  if (!response.ok) {
    throw new Error(`Resend event ${event} ${response.status}: ${await response.text()}`);
  }
}

const AD_CHANNELS = new Set(['linkedin']);
const clip = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined);

async function recordInSupabase(data, slug, kind, resendSynced, syncError) {
  const url = process.env.SUPABASE_URL;
  // The RPC is granted to anon, so the publishable key is enough; the service
  // key is preferred when present.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

  if (!url || !key) {
    console.log('SUPABASE_URL/KEY not set — skipping Supabase');
    return false;
  }

  // Writes go through a security-definer RPC rather than the table, so the
  // table itself stays closed to anon and the only exposed surface is a single
  // upsert of one row.
  const response = await fetch(`${url}/rest/v1/rpc/record_webinar_registration`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      payload: {
        webinar_slug: slug,
        // The RPC (migration webinar_registrations_source_from_payload) reads
        // this from the payload and the column is NOT NULL, so without it every
        // insert is rejected. Same value the table used to default to.
        // Ad landing pages (e.g. /webinar/<slug>/linkedin) send a channel so
        // paid sign-ups can be counted apart. Allowlisted: anything else falls
        // back to the usual value.
        source: AD_CHANNELS.has(data.source) ? data.source : 'webinar_registration',
        utm_source: clip(data.utm_source),
        utm_medium: clip(data.utm_medium),
        utm_campaign: clip(data.utm_campaign),
        utm_content: clip(data.utm_content),
        utm_term: clip(data.utm_term),
        // 'webinar' unless the WEBINARS entry says otherwise.
        kind,
        webinar_title: data.webinar || null,
        name: data.name,
        email: data.email,
        // The gate does not ask for one; the email's domain stands in so the
        // row is not blank.
        company: data.company || String(data.email).split('@')[1] || '',
        website: data.website,
        role: data.role,
        industry: data.industry,
        materials: data.materials || '',
        test_volume: data.volume,
        location: data.location,
        phone: data.phone || null,
        resend_synced: resendSynced,
        sync_error: syncError,
        submitted_at: data.timestamp || new Date().toISOString(),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  }

  return true;
}
