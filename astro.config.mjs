import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { SITE_URL, BLOG_HOST } from './src/site.mjs';

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  output: 'static',
  /* URLs have no trailing slash — the shape Webflow used, that Google indexed
     and that every canonical declares. 'file' output (about-us.html) is what
     makes Netlify serve /about-us directly; with the default 'directory'
     output it 301'd /about-us → /about-us/, so every canonical pointed at a
     redirect ("Alternate page with proper canonical tag" in Search Console). */
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [
    react(),
    sitemap({
      // Replay session pages are personal and gated; they have no business in
      // the sitemap (they are also noindex).
      // Partner funnels (/webinar/gis-*) and the invitation-only technical webinar
      // are unlisted: direct link only.
      // Paid-ad landing copies (/webinar/<slug>/linkedin and its /thank-you
      // conversion page) are noindex duplicates of the canonical webinar page;
      // Ahrefs flagged them as "Noindex page in sitemap" (2026-11-24 crawl).
      // scripts/check-sitemap-noindex.mjs fails the build if this ever drifts.
      // The two lead-magnet pages (/resources/roi-calculator, /resources/plastics-tensile-testing-guide)
      // are live but noindex until Leandro has approved and tested them (Dec 2026).
      // To index them: drop `noindex` on both pages and this exclusion.
      filter: (page) => {
        const path = new URL(page).pathname;
        if (/^\/resources\/(roi-calculator|plastics-tensile-testing-guide)\/?$/.test(path)) return false;
        return !/\/(session|booth|pre-assessment|pre-assessment-v2)(\/thank-you)?\/?$/.test(path) && !/^\/webinar\/(gis-|plastics-testing-dec-2026)/.test(path) && !/^\/webinar\/[^/]+\/linkedin(\/|$)/.test(path) && !/^\/survey\//.test(path);
      },
      /* Blog/post entries are rewritten without a trailing slash so each entry
         matches the page's own canonical exactly — a sitemap that disagrees
         with the canonical is a wasted signal. BLOG_HOST equals SITE_URL now
         that the blog is live (no staging host to redirect from). */
      serialize(item) {
        const u = new URL(item.url);
        if (/^\/(post|blog)(\/|$)/.test(u.pathname)) {
          item.url = `${BLOG_HOST}${u.pathname.replace(/\/$/, '')}`;
        }
        return item;
      },
    }),
  ],
});
