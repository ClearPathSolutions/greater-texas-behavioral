/**
 * Site-side fixes to Clarion's post body (ClickUp 1dfjb8ttb0c, Semrush audit of Dec 14, 2026).
 *
 * Runs on the output of `sanitizeHtml`, so every tag here is already in the
 * sanitizer's normal form: lower-case names, double-quoted attribute values.
 * Like the sanitizer it is dependency-free (regex, not a parser), and every
 * rewrite is narrow on purpose: a link or image it does not recognise is left
 * exactly as it came.
 *
 * 1. Internal links get the trailing slash this site uses (`trailingSlash: true`
 *    in next.config.mjs). Clarion wrote `/blog/<slug>` without it, so each
 *    link 308-redirected and Semrush counted 11 posts as having one internal
 *    link. Only relative `/paths` and absolute links on greatertexasbehavioral.com
 *    with no `?`, no `#` and no file extension change.
 * 2. In-article images with no alt (or an empty one) get the alt text from
 *    `IMAGE_ALT_OVERRIDES`, keyed by file name.
 * 3. In the References / Sources list, a link whose text is its own URL gets the
 *    citation text in front of it as its link text, and the trailing "- https://…"
 *    goes. A reference with no citation text uses the site's name (`samhsa.gov`).
 *    In-text `[n]` links (`#refN`) get a matching `id="refN"` on their reference,
 *    which the sanitizer's attribute allowlist does not carry through, so the
 *    footnotes jump to their source again.
 *
 * Clarion is fixing the same three things at the source (ClickUp 1dfjb8ttb0h).
 * Every rule here leaves already-clean output as it is, so this keeps working,
 * and does nothing, once Clarion's output is clean.
 */
import { IMAGE_ALT_OVERRIDES } from './image-alt-overrides';

/** This site's hosts, without `www.` (the same set the sanitizer treats as internal). */
const OWN_HOSTS = new Set(
  ['https://www.greatertexasbehavioral.com', process.env.NEXT_PUBLIC_SITE_URL]
    .filter((u): u is string => !!u)
    .map((u) => {
      try {
        return new URL(u).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        return '';
      }
    })
    .filter(Boolean),
);

/** The last path segment has a file extension (`.png`, `.pdf`): a file, not a page. */
const FILE_EXT = /\.[a-z0-9]{1,5}$/i;

/** `href` with the trailing slash, or unchanged when it is not an internal page link. */
export function withTrailingSlash(href: string): string {
  const raw = href.trim();
  if (!raw || raw.includes('?') || raw.includes('#')) return href;
  let prefix = '';
  let path = raw;
  const abs = /^(https?:\/\/([^/?#:]+))(\/.*)?$/i.exec(raw);
  if (abs) {
    if (!OWN_HOSTS.has(abs[2].toLowerCase().replace(/^www\./, ''))) return href;
    if (!abs[3]) return `${abs[1]}/`; // the home page, written without its slash
    prefix = abs[1];
    path = abs[3];
  } else if (!raw.startsWith('/') || raw.startsWith('//')) {
    return href; // mailto:, tel:, another scheme, protocol-relative or page-relative
  }
  if (path.endsWith('/')) return href;
  const last = path.slice(path.lastIndexOf('/') + 1);
  if (FILE_EXT.test(last)) return href;
  return `${prefix}${path}/`;
}

function trailingSlashes(html: string): string {
  return html.replace(/(<a\b[^>]*?\shref=")([^"]*)(")/gi, (_m, pre: string, href: string, post: string) =>
    `${pre}${withTrailingSlash(href)}${post}`,
  );
}

function imageAlts(html: string): string {
  return html.replace(/<img\b([^>]*?)(\s*\/?)>/gi, (full, attrs: string, close: string) => {
    const src = /\ssrc="([^"]*)"/i.exec(attrs)?.[1] ?? '';
    const file = src.split(/[?#]/)[0].split('/').pop() ?? '';
    const alt = IMAGE_ALT_OVERRIDES[file];
    if (!alt) return full;
    const current = /\salt="([^"]*)"/i.exec(attrs);
    if (current && current[1].trim()) return full; // Clarion's own alt wins
    const escaped = alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const rest = current ? attrs.replace(current[0], '') : attrs;
    return `<img alt="${escaped}"${rest}${close}>`;
  });
}

/** Where the References / Sources section starts and ends: [heading end, next h2 or end]. */
function referencesRange(html: string): [number, number] | null {
  const heading = /<h([23])\b[^>]*>\s*(?:references|sources)\s*:?\s*<\/h\1>/gi;
  let last: RegExpExecArray | null = null;
  for (let m = heading.exec(html); m; m = heading.exec(html)) last = m;
  if (!last) return null;
  const start = last.index + last[0].length;
  const next = html.slice(start).search(/<h2\b/i);
  return [start, next === -1 ? html.length : start + next];
}

function sameUrl(text: string, href: string): boolean {
  const norm = (s: string) => s.trim().replace(/&amp;/g, '&').replace(/\/+$/, '').toLowerCase();
  return norm(text) === norm(href);
}

function hostName(href: string): string {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(href);
  return m ? m[1].toLowerCase().replace(/^www\./, '') : href;
}

/** The inside of one reference (`<li>` or `<p>`), its bare-URL link replaced by its citation. */
function fixReference(inner: string): string {
  const links = [...inner.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  if (links.length !== 1) return inner; // none, or ambiguous: leave it
  const [whole, attrs, text] = links[0];
  const href = /\shref="([^"]*)"/i.exec(attrs)?.[1] ?? '';
  if (!href || /<[a-z]/i.test(text) || !sameUrl(text, href)) return inner;
  const at = links[0].index ?? 0;
  let before = inner.slice(0, at);
  const after = inner.slice(at + whole.length);
  // TipTap wraps a list item's text in one <p>: keep that wrapper outside the link.
  const open = /^(\s*<p\b[^>]*>)/i.exec(before)?.[1] ?? '';
  before = before.slice(open.length);
  // A "[2] " marker (the Sources-paragraph shape) stays in front of the link.
  const marker = /^(\s*\[\d+\]\s*)/.exec(before)?.[1] ?? '';
  before = before.slice(marker.length);
  const citation = before.replace(/[\s\-\u2013\u2014]+$/, '').trim();
  const label = citation || hostName(href);
  return `${open}${marker}<a${attrs}>${label}</a>${after}`;
}

/** Gives `#refN` targets their id: `<li>` by position, `<p>[N] …` by its marker. */
function referenceIds(section: string, wanted: Set<number>): string {
  if (!wanted.size) return section;
  let n = 0;
  return section.replace(/<(li|p)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag: string, attrs: string, inner: string) => {
    if (/\sid="/i.test(attrs)) return full;
    let num: number | null = null;
    if (tag.toLowerCase() === 'li') {
      n += 1;
      num = n;
    } else {
      const m = /^\s*\[(\d+)\]/.exec(inner);
      num = m ? Number(m[1]) : null;
    }
    if (num === null || !wanted.has(num)) return full;
    return `<${tag} id="ref${num}"${attrs}>${inner}</${tag}>`;
  });
}

function referenceLinks(html: string): string {
  const range = referencesRange(html);
  if (!range) return html;
  const [start, end] = range;
  const head = html.slice(0, start);
  let section = html.slice(start, end);
  const tail = html.slice(end);
  // A list item (even one holding a <p>) is fixed as a whole; a Sources
  // paragraph outside any list is fixed on its own.
  const lists: string[] = [];
  section = section.replace(/<(ol|ul)\b[^>]*>[\s\S]*?<\/\1>/gi, (list) => {
    lists.push(
      list.replace(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi, (_m, attrs: string, inner: string) =>
        `<li${attrs}>${fixReference(inner)}</li>`,
      ),
    );
    return `\u0000${lists.length - 1}\u0000`;
  });
  section = section.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (_m, attrs: string, inner: string) =>
    `<p${attrs}>${fixReference(inner)}</p>`,
  );
  section = section.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => lists[Number(i)]);
  // Footnotes: ids for the #refN links the body actually uses, never more.
  const wanted = new Set([...head.matchAll(/href="#ref(\d+)"/gi)].map((m) => Number(m[1])));
  if (wanted.size && !/\sid="ref\d+"/i.test(section)) {
    const hasList = /<(ol|ul)\b/i.test(section);
    section = hasList
      ? section.replace(/<(ol|ul)\b[^>]*>[\s\S]*?<\/\1>/i, (list) => referenceIds(list, wanted))
      : referenceIds(section, wanted);
  }
  return head + section + tail;
}

/** Every fix, in order. Never throws: on any failure the body comes back as it was. */
export function fixClarionBody(html: string): string {
  if (!html) return html;
  try {
    return referenceLinks(imageAlts(trailingSlashes(html)));
  } catch {
    return html;
  }
}
