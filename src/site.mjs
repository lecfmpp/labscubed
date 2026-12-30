// Single source of truth for the canonical site origin.
export const SITE_URL = 'https://labscubed.com';

// The blog used to canonicalise to https://www.labscubed.com because that is
// what Google had indexed for all 21 posts. www now hard-redirects to this
// apex (site-wide, unrelated to the blog), so a canonical pointing at www
// while every request 301s away from it would be a self-contradictory signal.
// The apex is the correct target now — it's where every visitor and crawler
// actually lands, and it matches SITE_URL used everywhere else on the site.
export const BLOG_ORIGIN = SITE_URL;

/* ------------------------------------------------------------------ *
 * Route bases
 * ------------------------------------------------------------------ *
 * Posts and the listing hub both live under /blog:
 *   - /blog/<slug>   — one page per article (src/pages/blog/[slug].astro)
 *   - /blog, /blog/page/2, /blog/category/<slug> — the listing
 * Posts used to be at /post/<slug> (the Webflow path); public/_redirects 301s
 * those. `page` and `category` are therefore not usable as post slugs.
 * ------------------------------------------------------------------ */
export const POST_BASE = '/blog';
export const BLOG_BASE = '/blog';
export const BLOG_HOST = BLOG_ORIGIN;

/** Absolute URL for a post. */
export const postUrl = (slug) => `${BLOG_HOST}${POST_BASE}/${slug}`;
/** Absolute URL for the blog index. */
export const blogUrl = () => `${BLOG_HOST}${BLOG_BASE}`;
