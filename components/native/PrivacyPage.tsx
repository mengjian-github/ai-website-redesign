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
      <div className="policy-reader ss-container">
        <nav className="policy-index" aria-label={t.policyContents}><strong>{t.policyContents}</strong>{content.sections.map((section, index) => <a href={`#${section.id}`} key={section.id}><span>{index + 1}</span>{section.title}</a>)}</nav>
        <div className="policy-sections">{content.sections.map(section => <section id={section.id} key={section.id}>
          <h2>{section.title}</h2><p><CopyText text={section.id === "your-files" ? "Local processing keeps files on your device. Analytics never stores file names, formats, contents or job details." : section.body.replace("We count page views and tool actions, including exports, without analytics cookies or visitor IDs. These counts measure activity, not unique people.", "We count page views, tool starts and successful completions from the time measurement is enabled. We record the event type, page path, site version and server time. We use no analytics cookies, visitor or session IDs, or third-party analytics. We respect Do Not Track and Global Privacy Control. These totals count actions. They cannot tell us how many different people visited.")} /></p>
        </section>)}</div>
      </div>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
