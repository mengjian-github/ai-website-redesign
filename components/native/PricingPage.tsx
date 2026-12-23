import { Faq, Section } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import ComparisonTable from "./ComparisonTable";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "../../lib/ui-strings";
import { ratio } from "./pixels";
import PricingPlans from "./PricingPlans";
import { CopyText } from "./CopyText";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [plans, compare, trust] = content.sections;
  return <>
    <SiteHeader config={config} routePath="/pricing/" />
    <main id="main" className="page-main pricing-page">
      <header className="inner-hero inner-hero--center ss-container">
        <h1>{content.h1}</h1><p className="page-lede"><CopyText text={content.heroText} /></p>
        {content.ctas.map(cta => <a className="ss-primary" href={cta.href} key={cta.href}>{cta.label}</a>)}
      </header>
      <section className="pricing-section ss-container" id={plans.id}>
        <h2 className="sr-only">{plans.title}</h2>
        <PricingPlans items={plans.items || []} t={t} />
      </section>
      <section className="ownership-note ss-container" id="report-example">
        <h2>Sample report: three ways to style one headline</h2>
        <p>Review Pro covers one direction per report, like Ink below. With Studio you can compare all three in one report.</p>
        <figure>
          <div className="row">
            {[["Ink", "#172554"], ["Pine", "#065F46"], ["Plum", "#86198F"]].map(([name, color]) => (
              <div key={name} style={{backgroundColor: "#FFFFFF", color, padding: "1em", flex: "1 1 14em"}}>
                <strong>{name} · {ratio(color, "#FFFFFF")}</strong>
                <p style={{color, fontSize: "1.5em"}}>Plan your next trip</p>
                <code>{color}</code>
              </div>
            ))}
          </div>
          <figcaption>Check each contrast ratio in the <a href="/#editor">free editor</a>. Choose “Try a sample”, then “Edit draft”. Set the background color to #FFFFFF and the text color to the hex code under each headline.</figcaption>
        </figure>
      </section>
      <section className="pricing-compare ss-container" id={compare.id}>
        <div className="section-heading"><h2>{compare.title}</h2><p><CopyText text={compare.body} /></p></div>
        {compare.table && <ComparisonTable table={compare.table} />}
      </section>
      <section className="ownership-note ss-container" id={trust.id}>
        <h2>{trust.title}</h2><p><CopyText text={trust.body} /></p>
      </section>
      <section className="ownership-note ss-container" id="billing-management">
        <h2>Manage or cancel your subscription</h2>
        <p>Sign in with the Google account you paid with and open the billing portal to see invoices, change your plan, or cancel. Cancelling stops the next renewal; your paid report allowance stays available until the period you already paid for ends.</p>
        <a className="ss-secondary" href="/api/pay/portal" data-shipsite-billing-portal="true">Open the billing portal</a>
      </section>
      {content.faq && <Section id="faq" title={t.faq}><Faq items={content.faq} /></Section>}
    </main>
    <SiteFooter config={config} />
  </>;
}
