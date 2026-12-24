import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

export default function PrivacyPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return <>
    <SiteHeader config={config} routePath="/privacy/" />
    <main id="main" className="page-main policy-page privacy-page">
      <header className="inner-hero ss-container"><h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p>
        {content.ctas.map(cta => <a className="quiet" href={cta.href} key={cta.href}>{cta.label}</a>)}
      </header>
      <article className="policy-reader ss-container">
        <nav className="policy-index" aria-label={t.policyContents}><strong>{t.policyContents}</strong>{content.sections.map((section, index) => <a href={`#${section.id}`} key={section.id}><span>{index + 1}</span>{section.title}</a>)}</nav>
        <div className="policy-sections">{content.sections.map(section => <section id={section.id} key={section.id}>
          <h2>{section.title}</h2><p><CopyText text={section.body} /></p>
        </section>)}</div>
      </article>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
