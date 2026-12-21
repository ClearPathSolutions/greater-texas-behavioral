import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CTABand from '@/components/CTABand';
import {
  getAllBlogSlugs,
  getBlogPost,
  formatClarionDate,
  coverAlt,
} from '@/lib/clarion-blog';
import { IconArrowLeft } from '@/components/ui/Icon';
import { pageMetadata, blogPostTitle } from '@/lib/seo';
import { site } from '@/lib/site';
import { sanitizeHtml } from '@/lib/sanitize-html';
import { fixClarionBody } from '@/lib/clarion-body-fixes';
import BlogCover from '@/components/BlogCover';
import ArticleByline from '@/components/ArticleByline';
import { getByline, type Byline, type BylinePerson } from '@/lib/byline';
import { canonicalPath } from '@/lib/seo';
import type { BlogPost } from '@/lib/clarion-blog';

export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getAllBlogSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const post = await getBlogPost(params.slug);
  // Unknown slugs render notFound() below; keep them out of the index.
  if (!post) {
    return pageMetadata({
      title: 'Article not found',
      description: site.description,
      path: `blog/${params.slug}`,
      noIndex: true,
    });
  }
  // SEO title (Clarion meta_title / local seoTitle) when set, else the H1;
  // brand only within 60 chars (ClickUp 1dfjb8tm5yn). The <h1> is unchanged.
  return pageMetadata({
    title: blogPostTitle(post.title, post.seoTitle || post.seo_meta?.title),
    absoluteTitle: true,
    description: post.excerpt || site.description,
    path: `blog/${post.slug}`,
    type: 'article',
    image: post.cover_image_url || '/og-image.jpg',
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: { slug: string };
}) {
  const post = await getBlogPost(params.slug);
  if (!post) notFound();
  const byline = getByline(post);

  return (
    <>
      <ArticleSchema post={post} byline={byline} />
      <article>
        {/* Hero */}
        <header className="relative isolate overflow-hidden bg-slate-900">
          <BlogCover
            src={post.cover_image_url}
            alt={coverAlt(post)}
            sizes="100vw"
            priority
            className="object-cover"
          />
          <div className="absolute inset-0 bg-slate-950/70" />
          <div className="container-x relative pt-28 pb-14 sm:pt-32 sm:pb-16 lg:pt-40 lg:pb-20">
            <div className="max-w-3xl">
              <div className="flex items-center gap-3 text-sm font-medium text-cream-100/80">
                {post.published_at && (
                  <time dateTime={post.published_at}>
                    {formatClarionDate(post.published_at)}
                  </time>
                )}
                {/* The author now appears in the byline under the H1. */}
              </div>
              <h1 className="h-display mt-4 text-cream-50">{post.title}</h1>
              <div className="text-cream-100/85">
                <ArticleByline byline={byline} />
              </div>
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="section bg-cream-50">
          <div className="container-narrow">
            {post.excerpt && (
              <p className="lead mb-8 border-l-4 border-tan-400 pl-5">
                {post.excerpt}
              </p>
            )}
            <div
              className="prose-tx"
              /* Audit CR-07. Clarion is the owner's own CMS and treated as
                 trusted, but the CSP still carries `script-src 'unsafe-inline'`,
                 so an `<img onerror=…>` in a post body would execute on the same
                 origin as the intake form. `sanitizeHtml` is allowlist-based and
                 runs server-side, so it costs nothing in the client bundle.
                 See lib/sanitize-html.ts for what it does and does not promise.
                 Then fixClarionBody (ClickUp 1dfjb8ttb0c): trailing slashes on
                 internal links, alt text for 4 images, citation text on
                 References links, and ids for the [n] footnotes. */
              dangerouslySetInnerHTML={{ __html: fixClarionBody(sanitizeHtml(post.body_html)) }}
            />

            <div className="mt-12 border-t border-cream-300 pt-8">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 font-semibold text-slate-700 hover:text-slate-900"
              >
                <IconArrowLeft className="h-4 w-4" />
                Back to all articles
              </Link>
            </div>
          </div>
        </div>
      </article>

      <CTABand
        title="Ready to talk to someone?"
        body="If any of this resonates, our admissions team is here — confidentially and without obligation."
        image="/images/tx-bluebonnet-field.jpg"
        imageAlt="Texas bluebonnet field at sunset"
      />
    </>
  );
}

/* ---------- schema (editorial-policy package: schema/clinical-article.jsonld) ---------- */

const orgRef = { '@id': `${site.url}/#organization` };

function personNode(person: BylinePerson) {
  const profile = person.bioPath ? `${site.url}${person.bioPath}` : person.externalUrl;
  if (profile) {
    return {
      '@type': 'Person',
      '@id': `${profile}#person`,
      url: profile,
      name: person.name,
      ...(person.credentials ? { honorificSuffix: person.credentials } : {}),
    };
  }
  // No bio page: name only. Both feeds credit a team ("… Editorial Team",
  // "The … Team") rather than a person, so don't call that a Person.
  return {
    '@type': /\bteam\b/i.test(person.name) ? 'Organization' : 'Person',
    name: person.name,
  };
}

function ArticleSchema({ post, byline }: { post: BlogPost; byline: Byline }) {
  const url = `${site.url}${canonicalPath(`blog/${post.slug}`)}`;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'MedicalWebPage',
              '@id': `${url}#webpage`,
              url,
              name: post.title,
              // Every post has a reviewer (the site default when none is named,
              // see lib/byline.ts). lastReviewed only with a real review date.
              ...(byline.lastReviewed ? { lastReviewed: byline.lastReviewed } : {}),
              reviewedBy: personNode(byline.reviewer),
              publisher: orgRef,
            },
            {
              '@type': 'BlogPosting',
              '@id': `${url}#article`,
              headline: post.title,
              mainEntityOfPage: { '@id': `${url}#webpage` },
              ...(post.published_at ? { datePublished: post.published_at } : {}),
              ...(byline.modified ? { dateModified: byline.modified } : {}),
              ...(byline.author ? { author: personNode(byline.author) } : {}),
              publisher: orgRef,
            },
          ],
        }),
      }}
    />
  );
}
