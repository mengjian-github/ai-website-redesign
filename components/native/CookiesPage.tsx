import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

export default function CookiesPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [cookies, independence] = content.sections;
  return <>
    <SiteHeader config={config} routePath="/cookies/" />
    <main id="main" className="page-main cookies-page">
      <header className="inner-hero ss-container"><h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p></header>
      <section className="cookie-declaration ss-container" id={cookies.id}>
        <div className="cookie-declaration__mark" aria-hidden="true"><span /><span /><span /></div>
        <svg className="cookie-glyph" viewBox="0 0 32 32" role="img" aria-hidden="true" focusable="false">
          <circle cx="16" cy="16" r="14" />
          <circle className="cookie-glyph__hole" cx="11" cy="12" r="2.4" />
          <circle className="cookie-glyph__hole" cx="20" cy="11" r="1.9" />
          <circle className="cookie-glyph__hole" cx="13" cy="21" r="2.1" />
          <circle className="cookie-glyph__hole" cx="21" cy="19" r="2.6" />
        </svg>
        <div><h2>{cookies.title}</h2><p><CopyText text={cookies.body.replace("We count page views and tool actions, including exports, without analytics cookies or visitor IDs. These counts measure activity, not unique people.", "We count page views, tool starts and successful completions from the time measurement is enabled. We record the event type, page path, site version and server time. We use no analytics cookies, visitor or session IDs, or third-party analytics. We respect Do Not Track and Global Privacy Control. These totals count actions. They cannot tell us how many different people visited.")} /></p>{content.ctas.map(cta => <a className="quiet" href={cta.href} key={cta.href}>{cta.label}</a>)}</div>
      </section>
      <section className="cookie-independence ss-container" id={independence.id}>
        <h2>{independence.title}</h2><p><CopyText text={independence.body} /></p>
      </section>
      <aside className="policy-return ss-container"><h2>{t.continueEditing}</h2><p>{t.cookieReturn}</p><a className="ss-primary" href="/#editor">{t.openEditor}</a></aside>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
