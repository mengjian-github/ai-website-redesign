// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  skip:'Skip to content',menu:'Menu',openMenu:'Open menu',closeMenu:'Close menu',primaryNav:'Primary navigation',mobileNav:'Mobile navigation',home:'home',builtWith:'Built with ShipSite', faq:'Frequently asked questions',comingSoon:'Coming soon',brand:'AI Website Redesign',copyright:'All rights reserved.',
  choose:'Choose a screenshot', drop:'Drop a webpage screenshot here',try:'Try a sample', local:'PNG, JPEG or WebP. Your image stays in this tab.',loading:'Reading screenshot colors…',bad:'Choose a readable PNG, JPEG or WebP.',tooBig:'Crop to 16 million pixels or less, with neither side longer than 16,384 pixels.',restart:'Start over',source:'Screenshot',draft:'Review draft',edit:'Edit draft',done:'Close editor', desktop:'Desktop',mobile:'Mobile', downloads:'Downloads',css:'CSS tokens',html:'Standalone HTML',txt:'Ranked checklist',
  example:'Harbor Health|Our practice|Contact|Care close to home|Find a clinician near you.|Book a visit|Upcoming visits|View your appointments or reschedule.', sampleName:'Appointment page',exampleHeading:'Book your next visit',exampleBody:'Check availability at your neighborhood clinic and choose a time that works for you.',genericHeading:'Welcome to our studio',genericBody:'Explore our latest projects and tell us what you have in mind.',genericAction:'Get in touch',sampleAction:'Find a time',
  heading:'Heading',body:'Body',action:'Button text',font:'Font',sans:'Sans serif',serif:'Serif',spacing:'Spacing',roomy:'Roomy',compact:'Compact',layout:'Layout',stack:'Stacked',split:'Split',ink:'Text color',fill:'Background color',hexError:'Enter # and six hexadecimal digits.',draftRatio:'Draft contrast',copyHint:'Starter text is editable. No text is read from the image.',
  x:'X',y:'Y',w:'Width',h:'Height',region:'Region name',full:'Full screenshot',area:'Selection',mark:'Mark region',bounds:'Enter whole pixels within the image. Width and height must be positive.',drag:'Drag over the screenshot or enter pixel bounds.',pick:'Use for draft',fg:'Foreground pixel',bg:'Background pixel',use:'Text size',unknown:'Unconfirmed',normal:'Normal',large:'Large',pair:'Save pair to checklist',pass:'Meets AA contrast for this size',fail:'Below AA contrast for this size',uncertain:'Confirm text size before judging contrast.',same:'These colors are identical.',saved:'Saved pairs',remove:'Remove',checklist:'Contrast review',adviceFail:'Increase contrast, then recheck the rendered text.',advicePass:'Check hover and focus colors separately.',unverified:'No screenshot pairs saved. Mark a region and save a pair to attach evidence.',checkWidth:'Review the headline and button at both widths. Confirm wrapping and spacing on the actual page.',threshold:'AA target',apply:'Apply region',palette:'Screenshot palette',
  regionHelp:'Drag to mark a region, tap two corners, or enter bounds in pixels.',whole:'Reset region',coords:'Pixel bounds',markModes:'Mark region|Pick foreground|Pick background',closeRegion:'Hide region controls',savedNote:'Pair saved',downloadHelp:'Correct the draft colors before downloading.',
  contactName:'Name',contactEmail:'Email for the reply',contactSubject:'What is this about?',contactEditor:'Editor help',contactDesign:'Design feedback',contactBilling:'Billing question',contactPrivacy:'Privacy request',contactOther:'Something else',contactMessage:'Message',contactSend:'Send message',contactSending:'Sending…',contactSuccess:'Your message was stored. Expect a reply at the email you provided.',contactError:'The message was not stored. Check your connection and try again.',contactMessageError:'Write at least 10 characters so there is enough detail to answer.',
  billingPeriod:'Billing period',monthly:'Monthly',yearly:'Yearly',policyContents:'On this page',continueEditing:'Return to the editor',policyReturn:'Your local editor remains available under these terms.',cookieReturn:'Review a screenshot without adding non-essential cookies.',openEditor:'Open AI Website Redesign',keepEditor:'Keep using the free editor',refundReturn:'Refund requests do not change access to the local editor.',refundHint:'',
  // toolErrorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
