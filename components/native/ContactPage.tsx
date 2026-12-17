import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import ContactForm from "./ContactForm";
import { CopyText } from "./CopyText";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [editor, ...remaining] = content.sections;
  return <>
    <SiteHeader config={config} routePath="/contact/" />
    <main id="main" className="page-main contact-page">
      <header className="inner-hero ss-container"><h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p></header>
      <section className="contact-workspace ss-container" aria-labelledby="contact-form-title" id={editor.id}>
        <div className="contact-workspace__intro"><h2 id="contact-form-title">{editor.title}</h2><p><CopyText text={editor.body} /></p>{editor.items?.map(item => <div className="contact-note" key={item.title}><h3>{item.title}</h3><p><CopyText text={item.body} /></p></div>)}</div>
        <ContactForm t={t} />
      </section>
      {remaining.map(section => <section className="contact-privacy ss-container" id={section.id} key={section.id}><h2>{section.title}</h2><p><CopyText text={section.body} /></p></section>)}
      {content.ctas.map(cta => <a className="quiet ss-container" href={cta.href} key={cta.href}>{cta.label}</a>)}
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
