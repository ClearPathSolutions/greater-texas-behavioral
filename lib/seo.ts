/**
 * Per-page metadata builder (fixes audit V0047).
 *
 * Next.js merges `openGraph` field-by-field with the parent layout, which is
 * exactly why og:url/og:title silently stayed at the site defaults on every
 * page: a page that sets only `title` inherits the layout's `openGraph.url`,
 * so all five pages advertised the homepage. Rather than repeat four
 * near-identical blocks per route, every page funnels through this helper so
 * canonical, og:url, og:title/description and the Twitter card can never
 * disagree with one another again.
 *
 * Paths are emitted WITH a trailing slash to match `trailingSlash: true` in
 * next.config.mjs, so the canonical target is the URL actually served (no
 * canonical -> redirect hop).
 */
import type { Metadata } from 'next';
import { site } from './site';

/** Normalises `''`, `'about'` and `'/about'` to `'/about/'`. */
export function canonicalPath(path = ''): string {
  const trimmed = path.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

/**
 * Build-time guard for `/sitemap.xml` and `/robots.txt`. Both are static, so a
 * throw here fails `next build` instead of shipping URLs that 308 (Semrush
 * flagged every canonical and all sitemap URLs when `site.url` was the apex
 * while Vercel serves `www.`).
 */
export function assertCanonicalOrigin(): string {
  const { protocol, host } = new URL(site.url);
  if (protocol !== 'https:' || !host.startsWith('www.')) {
    throw new Error(`site.url must be https://www.… (got ${site.url})`);
  }
  return site.url;
}

/** Longest blog-post <title> we aim for (ClickUp 1dfjb8tm5yn). */
export const BLOG_TITLE_MAX = 60;

/**
 * Finished <title> for a blog post: the SEO title when set (Clarion meta_title
 * or a local seoTitle), else the H1. Any brand already on it is stripped, then
 * " | Greater Texas Behavioral" is added only if the result stays within 60
 * chars. Never truncated, never "…". Pass to pageMetadata with absoluteTitle.
 */
export function blogPostTitle(h1: string, seoTitle?: string | null): string {
  const base = (seoTitle?.trim() || h1)
    .replace(/\s*[|–—-]\s*Greater Texas Behavioral( Health)?\s*$/i, '')
    .trim();
  const withBrand = `${base} | ${site.name}`;
  return withBrand.length <= BLOG_TITLE_MAX ? withBrand : base;
}

export function pageMetadata({
  title,
  description,
  path,
  image = '/og-image.jpg',
  type = 'website',
  noIndex = false,
  absoluteTitle = false,
}: {
  /** Page title WITHOUT the site-name suffix — the layout template adds it. */
  title: string;
  description: string;
  /** Route path, e.g. `'about'` or `''` for the homepage. */
  path?: string;
  image?: string;
  type?: 'website' | 'article';
  noIndex?: boolean;
  /**
   * Use the title verbatim instead of running it through the layout's
   * `%s | Greater Texas Behavioral` template. The homepage needs this — its
   * title already ends in the brand name.
   */
  absoluteTitle?: boolean;
}): Metadata {
  const url = canonicalPath(path);
  // og:title carries the full, share-ready title. Page `title` stays bare so
  // the layout's `%s | Greater Texas Behavioral` template still applies.
  const shareTitle = absoluteTitle ? title : `${title} | ${site.name}`;

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    ...(noIndex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type,
      locale: 'en_US',
      siteName: site.name,
      url,
      title: shareTitle,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: site.name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description,
      images: [image],
    },
  };
}
