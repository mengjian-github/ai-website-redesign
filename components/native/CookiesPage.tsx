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
        <div><h2>{cookies.title}</h2><p><CopyText text={cookies.body} /></p>{content.ctas.map(cta => <a className="quiet" href={cta.href} key={cta.href}>{cta.label}</a>)}</div>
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
