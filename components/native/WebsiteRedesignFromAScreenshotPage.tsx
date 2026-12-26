// /website-redesign-from-a-screenshot/ — a tool_variant content page in the
// site's own family: the same header, footer, type and section components as
// /ai-website-redesign-privacy/. No new tool, dependency, sign-in, upload or
// price: every word it shows comes from
// content/website-redesign-from-a-screenshot.json, rendered as written.
import { Cards } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { CopyText } from "./CopyText";

export default function WebsiteRedesignFromAScreenshotPage({ content, config }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} routePath="/website-redesign-from-a-screenshot/" />
    <main id="main" className="page-main policy-page screenshot-draft-page">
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
              {/* Numbered steps in ordered points, headings and their own body
                  travelling together in the text column (owner requirement O2). */}
              {steps.length > 0 && <ol className="ss-points">
                {steps.map(step => <li key={step.title}>
                  <div className="ss-point">
                    <h3><CopyText text={step.title} /></h3>
                    <p><CopyText text={step.body} /></p>
                  </div>
                </li>)}
              </ol>}
              {/* Bulleted sets render once, as equal-width Cards. */}
              {items.length > 0 && <Cards>
                {items.map(item => <div key={item.title}>
                  <h3><CopyText text={item.title} /></h3>
                  <p><CopyText text={item.body} /></p>
                </div>)}
              </Cards>}
            </section>;
          })}
          {/* A related guide beside this page's deliverable, so a reader who
              wants the privacy reasoning can step across from the page itself. */}
          <section id="related-pages">
            <h2>Related guide</h2>
            <p>The <a href="/ai-website-redesign-privacy/">screenshot privacy guide</a> explains where the file is processed and how to verify it yourself in DevTools' Network panel.</p>
          </section>
        </div>
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
