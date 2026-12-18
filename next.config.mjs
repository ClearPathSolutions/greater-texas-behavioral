/**
 * Production URL + security configuration.
 *
 * TRAILING SLASH (audit V0102)
 * The live production site (WordPress/WP Engine) is slash-canonical: every URL
 * in its sitemap ends in `/`, and the slashless form 301s to the slash form.
 * Every existing backlink, Search Console record and ad destination therefore
 * uses the slash form. We match that convention so the cutover costs zero
 * redirect hops and zero accumulated link equity.
 *   NOTE: this must be ratified portfolio-wide — all 12 production sites are
 *   slash-canonical today, so `true` is the convention that aligns everything.
 *
 * REDIRECTS
 * The old site's 9 indexed URLs are mapped below. Two slugs carry over
 * unchanged (`/` and `/what-we-treat`) and `/privacy-policy` is now a real page
 * again, so only the renamed and retired URLs need entries.
 * Destinations include the trailing slash so nothing takes a double hop.
 */
import { RETIRED_BLOG_SLUGS } from './lib/retired-blog-slugs.mjs';


/**
 * WordPress taxonomy/author archives that are indexed on production (audit
 * CR-15). All six return 200 today and appear in production's sitemap, and none
 * had a mapping — every one would have 404'd at cutover.
 *
 * Matched as path params rather than the six known literals so any tag or
 * category published on production between now and cutover is covered too.
 *
 * `:slug*` (zero-or-more segments), NOT `:slug`. The single-segment form was the
 * first fix and it left six live URLs still 404ing, because WordPress hangs a
 * feed off every archive: `/category/blog/feed/`, `/tag/detox/feed/` and
 * `/author/qhd-dev/feed/` all return 200 on production and are two segments deep.
 * Verified 2026-08-11. The wildcard also covers nested categories and any depth
 * added before cutover.
 */
const ARCHIVE_PREFIXES = ['category', 'tag', 'author'];

/** Blog posts that lived at the WordPress root and now live under /blog. */
const MIGRATED_POSTS = [
  'holiday-pressure-and-addiction-when-its-time-to-reach-out-for-help',
  'when-detox-is-the-right-first-step-in-addiction-recovery',
  'beyond-the-dry-january-trend-when-brief-abstinence-signals-a-need-for-clinical-intervention',
];

/**
 * Inherited Florida ("Seaside Wellness") articles with no Texas equivalent.
 * Sent to the blog index rather than 404'd so inbound links keep a useful
 * destination; they are not in our sitemap, so they will drop out of the index.
 */
const RETIRED_POSTS = [
  'west-palm-beach-addiction-treatment-guide',
  'how-to-find-a-luxury-detox',
];

/**
 * Content-Security-Policy.
 *
 * Scoped deliberately tight on `connect-src`/`form-action`: the insurance form
 * collects an insurance member ID and free-text health context, so the value
 * here is preventing that data from being posted anywhere other than our own
 * origin and Clarion. Verified against widget.v1.js / forms-capture.v1.js —
 * both talk only to https://api.clarionlabs.ai, use no iframes and open no
 * sockets.
 *
 * `script-src 'unsafe-inline'` is still required: the root layout ships three
 * small inline scripts (the `js` class, the campaign-attribution bootstrap and
 * the JSON-LD block) and Next.js inlines its own hydration
 * data.
 * Tightening this to a nonce needs `middleware.ts` to generate a per-request
 * nonce — worth doing, but it changes every route to dynamic rendering, so it
 * is intentionally left as a follow-up rather than bundled into this pass.
 */
const CSP = [
  "default-src 'self'",
  // CallTrackingMetrics added 2026-08-11 (see `analytics` in lib/site.ts).
  // Google Tag Manager was added alongside it and removed 2026-12-18 at the
  // owner's request; with it went the googletagmanager.com, google-analytics.com
  // and clarity.ms hosts (Microsoft Clarity was loaded by the GTM container).
  // Re-adding any of those hosts re-opens ISSUES.md CR-22.
  "script-src 'self' 'unsafe-inline' https://www.clarionlabs.ai https://264810.tctm.co https://*.tctm.co",
  "style-src 'self' 'unsafe-inline'",
  // Staff photos are served from the Quadrant support portal; next/image
  // also emits data:/blob: URLs for placeholders.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // `connect-src` is the one directive worth keeping tight: the insurance form
  // carries a member ID and free-text health context, so this is what stops that
  // payload reaching anywhere unintended. Each host below is here for a reason —
  // do not widen it to `https:` for convenience.
  //
  // `*.tctm.co` is load-bearing for lead attribution, not just for the number
  // swap: t.js tracks events with an XHR to `<account>.tctm.co/x.json`. Remove it
  // and the script still loads and still swaps numbers while silently recording
  // nothing — which is the exact failure mode `lib/attribution.ts` exists to fix.
  "connect-src 'self' https://api.clarionlabs.ai https://*.tctm.co https://api.calltrackingmetrics.com",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  // Matches the other Quadrant sites. includeSubDomains is safe: the only
  // hostnames that exist are the apex and www, both HTTPS on Vercel (checked
  // 2026-11-20 against DNS and certificate-transparency logs). Any subdomain
  // added later must serve HTTPS, or browsers that saw this header refuse it.
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Redundant with frame-ancestors, but still honoured by older crawlers/proxies.
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    // Nothing on the marketing site needs these. Revisit if telehealth video
    // is ever embedded directly rather than linked out to the clinical platform.
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    /**
     * Staff headshots from the Quadrant support portal (audit CR-20).
     *
     * Safe to optimize here, unlike blog covers: this host is single, known and
     * fixed — `lib/staff.ts` derives it from `STAFF_FEED_ORIGIN` and defaults to
     * this origin, so a CMS editor cannot introduce an unlisted hostname. Blog
     * cover hosts ARE editor-controlled and unbounded, which is why
     * `components/BlogCover.tsx` deliberately keeps them off `next/image` (an
     * unlisted host throws at request time and would 500 the blog).
     *
     * If STAFF_FEED_ORIGIN is ever pointed at another environment, add it here
     * too or the avatars will throw.
     */
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'support.quadranthealthgroup.com',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      // FR-1 (2026-11-20): withdrawn SUD-first blog posts -> the blog index.
      ...RETIRED_BLOG_SLUGS.map((slug) => ({
        source: `/blog/${slug}`,
        destination: '/blog/',
        permanent: true,
      })),
      // Renamed: WordPress `/insurance-verification/` -> `/verify-insurance/`
      {
        source: '/insurance-verification',
        destination: '/verify-insurance/',
        permanent: true,
      },
      // Audit CR-16 — `/insurance` is a live 301 alias on production
      // (`/insurance` -> `/insurance-verification/`), so it is a real inbound
      // path someone has linked, and it was mapped nowhere. Note audit row
      // V0116 claims production *serves* `/insurance`; it does not — it
      // redirects. The canonical production slug is `/insurance-verification/`,
      // which is already handled above.
      { source: '/insurance', destination: '/verify-insurance/', permanent: true },
      // Audit CR-15 — indexed WordPress archives (and their per-archive feeds)
      // -> the blog index. See ARCHIVE_PREFIXES above for why this is `:slug*`.
      ...ARCHIVE_PREFIXES.map((prefix) => ({
        source: `/${prefix}/:slug*`,
        destination: '/blog/',
        permanent: true,
      })),
      // Audit CR-17 — WordPress RSS. `/feed/` returns 200 on production and so
      // do its format variants: `/feed/atom/` is 200 and `/feed/rss/` is a live
      // 301. We ship no feed, so subscribed aggregators would break silently at
      // cutover. `:path*` catches every variant; sent to the blog index rather
      // than building an RSS route for 6 posts.
      { source: '/feed/:path*', destination: '/blog/', permanent: true },
      // `/comments/feed/` is a separate WordPress endpoint (site-wide comment
      // RSS), also 200 on production, and is NOT under /feed — it needs its own
      // entry or it 404s.
      { source: '/comments/:path*', destination: '/blog/', permanent: true },
      // Root-level WordPress posts now namespaced under /blog
      ...MIGRATED_POSTS.map((slug) => ({
        source: `/${slug}`,
        destination: `/blog/${slug}/`,
        permanent: true,
      })),
      // Retired inherited Florida content
      ...RETIRED_POSTS.map((slug) => ({
        source: `/${slug}`,
        destination: '/blog/',
        permanent: true,
      })),
      // Audit V0097 — adopt the portfolio-standard `/about` slug. `/about` is
      // now the canonical route; the old WordPress `/our-story/` (which IS
      // indexed on the live site) redirects to it.
      { source: '/our-story', destination: '/about/', permanent: true },
      // Audit V0098 — `/contact` is the portfolio standard; catch the two
      // variants used elsewhere in the portfolio so inbound links resolve.
      { source: '/contact-us', destination: '/contact/', permanent: true },
      { source: '/contact-location', destination: '/contact/', permanent: true },
      // Network-leader profiles removed at the client's request (2026-11-06).
      { source: '/team/pamela-tambini', destination: '/team/', permanent: true },
      { source: '/team/casey-hyatt', destination: '/team/', permanent: true },
      // Common inbound variant for the privacy page.
      { source: '/privacy', destination: '/privacy-policy/', permanent: true },
      // Job listings live on ADP Workforce Now, not on this site. Temporary
      // (307) on purpose: the ADP URL is owned by ADP and can change, and a
      // permanent redirect would be cached by browsers and crawlers against
      // the old destination.
      {
        source: '/careers',
        destination:
          'https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=e1094ba9-8b93-4f55-9dab-3102a4eaaa49&ccId=9200865814254_2&lang=en_US',
        permanent: false,
      },
    ];
  },
  // Blog images: Clarion stores them, this site serves them, so their address
  // (and image-search credit) is this domain's. lib/clarion-blog.ts points every
  // Clarion image at /blog-images/; this proxies it to Clarion's bytes route,
  // which answers with the image itself (never a redirect to Clarion).
  async rewrites() {
    return [
      {
        source: '/blog-images/:path*',
        destination: 'https://api.clarionlabs.ai/blog/public/image-inline/:path*',
      },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
