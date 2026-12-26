// /ai-website-redesign-privacy/ — a guide page in the site's own content
// family: the same header, footer, sections and FAQ as /contact/ and the
// policy pages, no tool and no new look. Every word it shows comes from
// content/ai-website-redesign-privacy.json.
import { Cards, Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { CopyText } from "./CopyText";

export default function AiWebsiteRedesignPrivacyPage({ content, config }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} routePath="/ai-website-redesign-privacy/" />
    <main id="main" className="page-main policy-page ai-redesign-privacy-page">
      <header className="inner-hero ss-container">
        <h1>{content.h1}</h1>
        <p className="page-lede"><CopyText text={content.heroText} /></p>
        {content.ctas.map(cta => <a className="quiet" href={cta.href} key={cta.href}>{cta.label}</a>)}
      </header>
      <div className="policy-reader ss-container">
        <nav className="policy-index" aria-label="On this page">
          <strong>On this page</strong>
          {content.sections.map((section, index) => <a href={`#${section.id}`} key={section.id}><span>{index + 1}</span>{section.title}</a>)}
        </nav>
        <div className="policy-sections">
          {content.sections.map(section => {
            const steps = section.steps ?? [];
            const items = section.items ?? [];
            return <section id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              {section.body ? <p><CopyText text={section.body} /></p> : null}
              {/* One .ss-point per li, whether the section numbers its steps
                  or bullets them: the marker stays in the list's own narrow
                  column and the heading plus its body travel together in the
                  text column, left-aligned with each other. */}
              {steps.length > 0 && <ol className="ss-points">
                {steps.map(step => <li key={step.title}>
                  <div className="ss-point">
                    <h3><CopyText text={step.title} /></h3>
                    <p><CopyText text={step.body} /></p>
                  </div>
                </li>)}
              </ol>}
              {items.length > 0 && <ul className="ss-points">
                {items.map(item => <li key={item.title}>
                  <div className="ss-point">
                    <h3><CopyText text={item.title} /></h3>
                    <p><CopyText text={item.body} /></p>
                  </div>
                </li>)}
              </ul>}
              {items.length > 0 && <Cards>
                {items.map(item => <div key={item.title}>
                  <h3><CopyText text={item.title} /></h3>
                  <p><CopyText text={item.body} /></p>
                </div>)}
              </Cards>}
            </section>;
          })}
        </div>
      </div>
      {content.faq && <Section id="faq" title="Frequently asked questions"><Faq items={content.faq} /></Section>}
      <Section id="related-pages" title="Related page">
        <p>Want the deliverable itself? Read <a href="/website-redesign-from-a-screenshot/">Website redesign from a screenshot: an editable draft a designer can refine</a> — what you get, and what you do not.</p>
      </Section>
    </main>
    <SiteFooter config={config} />
  </>;
}
