import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import { CopyText } from "./CopyText";

export default function RefundPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [refund, ...remaining] = content.sections;
  return <>
    <SiteHeader config={config} routePath="/refund/" />
    <main id="main" className="page-main refund-page">
      <header className="inner-hero ss-container"><h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p></header>
      <section className="refund-window ss-container" id={refund.id}><strong aria-hidden="true">14</strong><div><h2>{refund.title}</h2><p><CopyText text={refund.body} /></p><div className="refund-request__action">{content.ctas.map(cta => <a className="ss-primary" href={cta.href} key={cta.href}>{cta.label}</a>)}<span>{t.refundHint}</span></div></div></section>
      {remaining.map(section => <section className="refund-law ss-container" id={section.id} key={section.id}><h2>{section.title}</h2><p><CopyText text={section.body} /></p></section>)}
      <aside className="policy-return ss-container"><h2>{t.keepEditor}</h2><p>{t.refundReturn}</p><a className="quiet" href="/#editor">{t.openEditor}</a></aside>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
