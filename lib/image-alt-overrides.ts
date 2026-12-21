/**
 * Alt text for Clarion in-article images that were published without one
 * (ClickUp 1dfjb8ttb0c, Semrush audit of Dec 14, 2026).
 *
 * Keyed by the image's file name, which is content-addressed in Clarion
 * (`/blog-images/blog/<org>/<hash>.png`), so a key can only ever match the
 * picture it describes. Applied by `fixClarionBody` only when the `<img>` has
 * no alt or an empty one: alt text written in Clarion always wins.
 *
 * The copy is Michael's, from the ticket, word for word.
 */
export const IMAGE_ALT_OVERRIDES: Record<string, string> = {
  // All four are on /blog/virtual-iop-in-texas-how-online-treatment-works/, in this order.
  '370f824036a425754ca7889c3280074e.png':
    'Infographic showing a virtual IOP between weekly therapy and residential care, with group sessions, individual therapy, case management and skills training delivered over video',
  'a5d5b3b5978170c875f89e99cdf11541.png':
    'Table comparing weekly outpatient therapy, virtual IOP, in-person IOP and residential treatment by structure, living situation and who each typically suits',
  'e8a6715efe8d423922c16b014888adc6.png':
    'Checklist of who a virtual IOP fits and when to consider a higher level of care, such as withdrawal risk, an unsafe home or a crisis',
  '14e308a39676fb66d8dcec3794a9d523.png':
    'Checklist of five things to verify before enrolling in a virtual IOP: Texas licensure, license status, platform security, human clinical judgment, and insurance and cost',
};
