/* /api/geo — the visitor's country, for the ROI calculator's technician-cost
 * estimate. Returns only the ISO country code Netlify derives from the request
 * IP; nothing is logged or stored. Never cached, so one visitor's country is
 * never served to another. */
import type { Config, Context } from '@netlify/edge-functions';

export default async (_request: Request, context: Context) =>
  new Response(JSON.stringify({ country: context.geo?.country?.code ?? null }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  });

export const config: Config = { path: '/api/geo' };
