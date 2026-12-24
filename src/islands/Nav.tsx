/* Nav island (client:load) — desktop bar + mobile hamburger drawer.
   Links replicate the old Webflow header, including the Resources dropdown;
   all are root-relative (www 301s to the apex, so absolute www URLs cost a hop). A Testing Equipment dropdown holds the two product pages, followed by a Solutions dropdown whose label also links to /solutions. The Resources dropdown lists the ROI calculator and the plastics guide (lead magnets, Dec 2026). */
import React from 'react';
import { Button } from '../lib/ui';

const HOME = '/';
// Root-relative paths are used for anything this Netlify build serves or
// proxies, so the visitor stays on the host that has the page. www.labscubed.com
// 301s to the apex, so an absolute www URL costs a redirect hop.
const productLinks: [string, string][] = [
  ['Rubber Testing', '/rubber-testing'],
  ['Plastic Testing', '/plastic-testing'],
];
const mainLinks: [string, string][] = [
  ['Webinars', '/webinar'],
  ['Events', '/events'],
  // Promoted out of the Resources dropdown — it was the most useful thing in
  // there and invisible behind a hover.
  ['Blog', '/blog'],
  ['About Us', '/about-us'],
];
// Solutions dropdown (Dec 2026): the Solutions cluster from Mo'min's sitemap.
const SOLUTIONS = '/solutions';
const solutionLinks: [string, string][] = [
  ['Automated Materials Testing', '/solutions/automated-materials-testing'],
  ['Rubber Testing Solutions', '/solutions/rubber-testing'],
  ['Plastic Testing Solutions', '/solutions/plastic-testing'],
  ['Tensile Testing Solutions', '/solutions/tensile-testing'],
  ['Flexural Testing Solutions', '/solutions/flexural-testing'],
  ['All solutions', SOLUTIONS],
];
const resourceLinks: [string, string][] = [
  ['ROI calculator', '/resources/roi-calculator'],
  ['Plastics tensile guide', '/resources/plastics-tensile-testing-guide'],
  ['ASTM D638', '/resources/astm-d638-iso-527-2-plastic-tensile-testing'],
  ['ASTM D412', '/resources/astm-d412-iso-37-rubber-tensile-testing'],
  ['All resources', '/resources'],
];
// The header CTA sends visitors to the Resources hub (it was Get a Quote from
// 2026-09-14, and "Download our White-Paper" before that; changed 2026-10-21).
// Quote requests are still one click away in the footer and on the product pages.
const QUOTE = '/resources';
const CTA_LABEL = 'Check Resources';

/* Hover dropdown shared by Solutions and Resources (desktop). */
function NavDropdown({ label, links, align, href }: { label: string; links: [string, string][]; align: 'left' | 'right'; href?: string }) {
  // With an href the label is itself a link; without one it only opens the menu.
  const Trigger = href ? 'a' : 'button';
  const [isOpen, setIsOpen] = React.useState(false);
  return (
    <div
      style={{ position: "relative" }}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsOpen(false); }}
    >
      <Trigger href={href} style={{ all: "unset", cursor: "pointer", color: "rgba(255,255,255,0.85)", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 5 }} className="lc-navlink" aria-haspopup="true" aria-expanded={isOpen}>{label}
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .2s ease" }}><path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Trigger>
      <div style={{ position: "absolute", top: "100%", [align]: 0, paddingTop: 14, opacity: isOpen ? 1 : 0, visibility: isOpen ? "visible" : "hidden", transform: isOpen ? "translateY(0)" : "translateY(-6px)", transition: "opacity .18s ease, transform .18s ease, visibility .18s", pointerEvents: isOpen ? "auto" : "none" }}>
        <div style={{ minWidth: 240, background: "rgba(0,0,0,0.96)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: 8, boxShadow: "0 18px 40px rgba(0,0,0,0.45)", display: "flex", flexDirection: "column", gap: 2 }}>
          {links.map(([l, href]) => (
            <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 13.5, textDecoration: "none", padding: "10px 12px", borderRadius: 8, whiteSpace: "nowrap" }} className="lc-navlink lc-navdrop">{l}</a>
          ))}
        </div>
      </div>
    </div>
  );
}

/* `showQuote` hides the header's primary button (Check Resources). No page turns it off today; it exists so
   a single-purpose page can carry exactly one call to action.

   `inFlow` takes the bar out of overlay mode. By default it is absolutely
   positioned so it floats transparently over the dark hero (the homepage).
   Pages that stack it under something else — e.g. the webinar countdown bar —
   pass inFlow so the two sit one above the other instead of on top of each
   other.

   `sticky` is for pages with no dark hero for the bar to float over — the
   blog listing and category hubs. It goes position:sticky with its own solid
   black background instead of floating transparently, but keeps the exact
   same dark colour scheme (white logo, white links, teal CTA) as every other
   page — there is no separate "light" theme anymore. */
export default function Nav({ inFlow = false, showQuote = true, sticky = false }: { inFlow?: boolean; showQuote?: boolean; sticky?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const position = inFlow ? ('relative' as const) : ('absolute' as const);
  const barPos: React.CSSProperties = sticky
    ? { position: "sticky", top: 0, background: "#000", borderBottom: "1px solid rgba(255,255,255,0.08)" }
    : { position, top: 0, left: 0, right: 0 };

  const cta = showQuote ? (
    <Button variant="primary" size="sm" href={QUOTE}>{CTA_LABEL}</Button>
  ) : (
    <img src="/assets/img/logo.webp" alt="" aria-hidden="true" width={419} height={104} style={{ height: 34, width: "auto", display: "block", visibility: "hidden" }} />
  );

  /* Both bars are in the server HTML; CSS (.lc-nav-* in styles.css) shows one.
     A JS width check would paint the desktop bar on phones until hydration. */
  return (
    <>
      <div className="lc-nav-mobile" style={{ ...barPos, zIndex: sticky ? 40 : 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px" }}>
          <a href={HOME}><img src="/assets/img/logo.webp" alt="LabsCubed" width={419} height={104} style={{ height: 28, width: "auto", display: "block" }} /></a>
          <button onClick={() => setOpen((o) => !o)} aria-label="Menu" style={{ all: "unset", cursor: "pointer", width: 42, height: 42, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 10, background: "rgba(255,255,255,0.1)" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              {open
                ? <path d="M6 6l12 12M18 6L6 18" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
                : <path d="M4 7h16M4 12h16M4 17h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
        {open && (
          <div style={{ background: "rgba(0,0,0,0.96)", borderTop: "1px solid rgba(255,255,255,0.1)", padding: "12px 20px 24px", display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ padding: "12px 0 4px", fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)" }}>Testing Equipment</div>
            {productLinks.map(([l, href]) => (
              <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, textDecoration: "none", padding: "10px 0 10px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{l}</a>
            ))}
            <div style={{ padding: "12px 0 4px", fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)" }}><a href={SOLUTIONS} style={{ color: "inherit", textDecoration: "none" }}>Solutions →</a></div>
            {solutionLinks.map(([l, href]) => (
              <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, textDecoration: "none", padding: "10px 0 10px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{l}</a>
            ))}
            {mainLinks.map(([l, href]) => (
              <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 16, textDecoration: "none", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{l}</a>
            ))}
            <div style={{ padding: "12px 0 4px", fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)" }}>Resources</div>
            {resourceLinks.map(([l, href]) => (
              <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 15, textDecoration: "none", padding: "10px 0 10px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{l}</a>
            ))}
            {showQuote && <div style={{ marginTop: 16 }}><Button variant="primary" size="sm" href={QUOTE}>{CTA_LABEL}</Button></div>}
          </div>
        )}
      </div>
      <div className="lc-nav-desktop" style={{ ...barPos, zIndex: sticky ? 40 : 10, justifyContent: "center" }}>
        <div style={{ width: "100%", maxWidth: 1392, padding: "18px 26px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <a href={HOME}><img src="/assets/img/logo.webp" alt="LabsCubed" width={419} height={104} style={{ height: 34, width: "auto", display: "block" }} /></a>
          <nav style={{ display: "flex", gap: "clamp(14px, 2vw, 26px)", whiteSpace: "nowrap", alignItems: "center", ...(showQuote ? {} : { flex: 1, justifyContent: "center" }) }}>
            <NavDropdown label="Testing Equipment" links={productLinks} align="left" />
            <NavDropdown label="Solutions" href={SOLUTIONS} links={solutionLinks} align="left" />
            {mainLinks.map(([l, href]) => (
              <a key={l} href={href} style={{ color: "rgba(255,255,255,0.85)", fontSize: 13, textDecoration: "none" }} className="lc-navlink">{l}</a>
            ))}
            <NavDropdown label="Resources" links={resourceLinks} align="right" />
          </nav>
          {cta}
        </div>
      </div>
    </>
  );
}
