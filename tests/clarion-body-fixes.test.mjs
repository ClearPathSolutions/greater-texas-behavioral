/**
 * Unit test for lib/clarion-body-fixes.ts (ClickUp 1dfjb8ttb0c).
 *
 * Needs no server. Compiles the fixes (and the sanitizer they run after) with
 * the `typescript` devDependency, the same way tests/sanitize-html.test.mjs does.
 * The inputs are the shapes the live posts had on Dec 21, 2026.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'gtb-body-fixes-'));
execFileSync(
  'npx',
  [
    'tsc', 'lib/clarion-body-fixes.ts', 'lib/sanitize-html.ts', '--outDir', out,
    '--target', 'es2020', '--module', 'esnext', '--moduleResolution', 'bundler',
  ],
  { stdio: 'inherit' },
);
writeFileSync(join(out, 'package.json'), '{"type":"module"}');
// tsc keeps the extensionless relative import; Node's ESM loader needs the extension.
const fixesPath = join(out, 'clarion-body-fixes.js');
const { readFileSync } = await import('node:fs');
writeFileSync(fixesPath, readFileSync(fixesPath, 'utf8').replace("'./image-alt-overrides'", "'./image-alt-overrides.js'"));
const { fixClarionBody, withTrailingSlash } = await import(pathToFileURL(fixesPath).href);
const { sanitizeHtml } = await import(pathToFileURL(join(out, 'sanitize-html.js')).href);

let pass = 0;
let fail = 0;

function eq(label, got, want) {
  if (got === want) {
    pass++;
    console.log(`PASS  ${label}`);
  } else {
    fail++;
    console.log(`FAIL  ${label}\n        got:  ${JSON.stringify(got)}\n        want: ${JSON.stringify(want)}`);
  }
}

function has(label, got, needles, { not = [] } = {}) {
  const problems = [
    ...needles.filter((n) => !got.includes(n)).map((n) => `lost ${JSON.stringify(n)}`),
    ...not.filter((n) => got.includes(n)).map((n) => `still has ${JSON.stringify(n)}`),
  ];
  if (problems.length) {
    fail++;
    console.log(`FAIL  ${label}\n        out: ${JSON.stringify(got)}`);
    problems.forEach((p) => console.log(`        !! ${p}`));
  } else {
    pass++;
    console.log(`PASS  ${label}`);
  }
}

const render = (html) => fixClarionBody(sanitizeHtml(html));

console.log('───── 1. internal links get the trailing slash ─────');
eq('blog link', withTrailingSlash('/blog/signs-of-depression-in-men-12-warning-easy-miss'), '/blog/signs-of-depression-in-men-12-warning-easy-miss/');
eq('already slashed', withTrailingSlash('/blog/a/'), '/blog/a/');
eq('home page', withTrailingSlash('/'), '/');
eq('own host, absolute', withTrailingSlash('https://www.greatertexasbehavioral.com/virtual-iop'), 'https://www.greatertexasbehavioral.com/virtual-iop/');
eq('own host without www', withTrailingSlash('https://greatertexasbehavioral.com/contact'), 'https://greatertexasbehavioral.com/contact/');
eq('own host root', withTrailingSlash('https://www.greatertexasbehavioral.com'), 'https://www.greatertexasbehavioral.com/');
for (const href of [
  'https://nida.nih.gov/research', '/blog-images/blog/x/370f824036a425754ca7889c3280074e.png', '/files/guide.pdf',
  '/blog/a?utm=x', '/blog/a#faq', '#ref1', 'mailto:care@example.com', 'tel:+15555550100', '//cdn.example.org/x', 'next-post',
]) eq(`left alone: ${href}`, withTrailingSlash(href), href);

has('a live body: every internal link slashed, external and anchors untouched',
  render('<p>See <a href="/blog/signs-of-depression-in-men-12-warning-easy-miss">signs</a>, <a href="https://www.greatertexasbehavioral.com/admissions">admissions</a>, <a href="https://bhec.texas.gov/x" target="_blank">BHEC</a> and the note<sup><a href="#ref1">[1]</a></sup>.</p>'),
  ['href="/blog/signs-of-depression-in-men-12-warning-easy-miss/"', 'href="https://www.greatertexasbehavioral.com/admissions/"', 'href="https://bhec.texas.gov/x"', 'href="#ref1"'],
  { not: ['easy-miss"'] });

console.log('───── 2. alt text for the 4 images ─────');
const IMG = '/blog-images/blog/b7b35e4d-2b08-4513-830c-5829a3fab6cb/';
has('no alt: gets the ticket copy, keeps size',
  render(`<img height="880" src="${IMG}370f824036a425754ca7889c3280074e.png" width="1200">`),
  ['alt="Infographic showing a virtual IOP between weekly therapy and residential care, with group sessions, individual therapy, case management and skills training delivered over video"', 'width="1200"', 'height="880"']);
has('empty alt: filled',
  render(`<img alt="" src="${IMG}14e308a39676fb66d8dcec3794a9d523.png">`),
  ['alt="Checklist of five things to verify before enrolling in a virtual IOP: Texas licensure, license status, platform security, human clinical judgment, and insurance and cost"'],
  { not: ['alt=""'] });
has('an alt written in Clarion wins',
  render(`<img alt="Levels of care chart" src="${IMG}a5d5b3b5978170c875f89e99cdf11541.png">`),
  ['alt="Levels of care chart"'], { not: ['Table comparing'] });
has('another image is untouched', render(`<img src="${IMG}07bf852940d461803b6d91405a6fbd6a.png">`), ['<img src='], { not: ['alt='] });
const four = render(['370f824036a425754ca7889c3280074e', 'a5d5b3b5978170c875f89e99cdf11541', 'e8a6715efe8d423922c16b014888adc6', '14e308a39676fb66d8dcec3794a9d523'].map((h) => `<img src="${IMG}${h}.png">`).join(''));
eq('all four described', (four.match(/ alt="[^"]+"/g) || []).length, 4);

console.log('───── 3. References link text and footnotes ─────');
const LIST =
  '<p>Fact<sup><a href="#ref1">[1]</a></sup> and another<sup><a href="#ref2">[2]</a></sup>.</p><h2>References</h2><ol>' +
  '<li><p>National Institute on Drug Abuse (NIDA). Supporting scientific research on drug use and addiction. - <a href="https://nida.nih.gov" rel="noopener noreferrer" target="_blank">https://nida.nih.gov</a></p></li>' +
  '<li><p>Substance Abuse and Mental Health Services Administration. SAMHSA Home: Helplines, 988 Suicide &amp; Crisis Lifeline, and Treatment Locators. - <a href="https://www.samhsa.gov/" rel="noopener noreferrer" target="_blank">https://www.samhsa.gov</a></p></li>' +
  '</ol>';
const list = render(LIST);
has('the ticket\'s before/after, exactly',
  list,
  ['<li id="ref1"><p><a href="https://nida.nih.gov" rel="noopener noreferrer" target="_blank">National Institute on Drug Abuse (NIDA). Supporting scientific research on drug use and addiction.</a></p></li>'],
  { not: ['>https://nida.nih.gov<', '- <a'] });
has('a trailing slash on the href still counts as the same URL', list,
  ['target="_blank">Substance Abuse and Mental Health Services Administration. SAMHSA Home: Helplines, 988 Suicide &amp; Crisis Lifeline, and Treatment Locators.</a>'],
  { not: ['>https://www.samhsa.gov<'] });
has('footnotes jump: each #refN has its id', list, ['<li id="ref1">', '<li id="ref2">', 'href="#ref1"', 'href="#ref2"']);

const SOURCES =
  '<p>Rules apply [2].<sup><a href="#ref1">[1]</a></sup></p><h2>Sources</h2>' +
  '<p>[1] Texas Health and Human Services. <em>Adult Substance Use Outpatient Treatment.</em> Texas HHS. - <a href="https://www.hhs.texas.gov/services/x" rel="noopener noreferrer" target="_blank">https://www.hhs.texas.gov/services/x</a></p>' +
  '<p>[2] Texas Behavioral Health Executive Council. <em>Virtual Practice and Mobility FAQs.</em> State of Texas. - <a href="https://bhec.texas.gov/tbhec/virtual-practice-and-mobility-faqs/" rel="noopener noreferrer" target="_blank">https://bhec.texas.gov/tbhec/virtual-practice-and-mobility-faqs/</a></p>';
const sources = render(SOURCES);
has('Sources paragraphs (the virtual IOP post): [n] stays outside the link', sources,
  ['<p id="ref1">[1] <a href="https://www.hhs.texas.gov/services/x" rel="noopener noreferrer" target="_blank">Texas Health and Human Services. <em>Adult Substance Use Outpatient Treatment.</em> Texas HHS.</a></p>',
   '>Texas Behavioral Health Executive Council. <em>Virtual Practice and Mobility FAQs.</em> State of Texas.</a>'],
  { not: ['>https://bhec.texas.gov'] });

has('no citation text: the site name is the link text',
  render('<h2>References</h2><ol><li><p><a href="https://www.samhsa.gov" target="_blank">https://www.samhsa.gov</a></p></li></ol>'),
  ['target="_blank">samhsa.gov</a>']);

const BODY_LINK = '<p>Visit <a href="https://findtreatment.gov" target="_blank">https://findtreatment.gov</a> today.</p>';
has('a bare-URL link in the body (outside References) is unchanged',
  render(BODY_LINK + '<h2>References</h2><ol><li><p>A. B. - <a href="https://x.org">https://x.org</a></p></li></ol>'),
  ['>https://findtreatment.gov</a> today.']);

const CLEAN = '<h2>References</h2><ol><li id="ref1"><p>American Psychological Association. <a href="https://dictionary.apa.org/x" rel="noopener noreferrer" target="_blank">APA Dictionary of Psychology</a>. 2018.</p></li></ol>';
eq('already-clean Clarion output is left exactly as it is', fixClarionBody(CLEAN), CLEAN);
eq('empty body', fixClarionBody(''), '');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
