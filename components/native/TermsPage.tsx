import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

export default function TermsPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return <>
    <SiteHeader config={config} routePath="/terms/" />
    <main id="main" className="page-main terms-page">
      <header className="inner-hero ss-container"><h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p>
        {content.ctas.map(cta => <a className="quiet" href={cta.href} key={cta.href}>{cta.label}</a>)}
      </header>
      <div className="terms-ledger ss-container">{content.sections.map((section, index) => <section id={section.id} key={section.id}>
        <span className="terms-ledger__number" aria-hidden="true">{index + 1}</span>
        <div><h2>{section.title}</h2><p><CopyText text={section.body} /></p></div>
      </section>)}</div>
      <aside className="policy-return ss-container"><h2>{t.continueEditing}</h2><p>{t.policyReturn}</p><a className="ss-primary" href="/#editor">{t.openEditor}</a></aside>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
