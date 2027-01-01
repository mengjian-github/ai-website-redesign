import {HeroTool,Section,Faq,Points} from '@/components/Layout'
import {SiteHeader,SiteFooter} from '@/components/site/SiteChrome'
import {uiStringsFor} from '@/lib/ui-strings'
import type {NativeRouteProps} from './registry'
import Editor from './Editor'
import {CopyText} from './CopyText'
export default function HomePage({content,config,route}:NativeRouteProps){
 const t=uiStringsFor(config.language)
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} intro={content.heroText} id="editor"><Editor t={t}/></HeroTool>
 <Section title="A redesign you can check">
   <p>Start an AI website redesign with one question: can a patient tell how to book a visit? In the Harbor Health sample, the button says “Book a visit” but the headline says only “Care close to home.”</p>
   <p>Use the AI website redesign tool to check the button’s legibility first. Then try a headline that names the task and see how it reads on two screens.</p>
 </Section>
 <Section title="Before: What gets in the way?">
   <div className="ss-grid">
     <figure><img loading="lazy" src="/images/appointment.png" alt="Harbor Health screenshot with Care close to home above a green Book a visit button"/><figcaption>Original appointment page · 1080 × 700</figcaption></figure>
     <div className="ss-flow">
       <p>The white lettering (#FFFFFF) on green (#287262) measures <strong>5.72:1</strong>. That clears the <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html">WCAG AA minimum of 4.5:1 for normal text</a>.</p>
       <p>There’s no need to darken this button to meet that threshold. Instead, bring the booking action up into the headline so patients see it before they reach the button.</p>
     </div>
   </div>
 </Section>
 <Section title="After: Check the change at two widths">
   <p>In the single-page draft from that screenshot, change “Book your next visit” to “Book a clinic visit.” Read the heading and “Find a time” together in each preview. Does the next step still make sense when the supporting sentence wraps?</p>
   <div className="ss-grid">
     <figure><img loading="lazy" src="/images/visit-desktop.png" alt="Desktop draft with Book a clinic visit and Find a time"/><figcaption>Desktop · edited draft</figcaption></figure>
     <figure><img loading="lazy" src="/images/visit-mobile.png" alt="Mobile draft with the same clinic booking headline and action"/><figcaption>Mobile · same draft</figcaption></figure>
   </div>
   <p>Draft contrast reads <strong>13.14:1</strong>. That’s the draft’s text and background, not a second measurement of the green button. The previews help you spot awkward breaks, but you still need to <a href="https://www.w3.org/WAI/WCAG22/Understanding/reflow.html">check reflow</a> on the live page.</p>
   <table className="ss-contrast-table">
     <caption>The same check, step by step</caption>
     <thead><tr><th scope="col">Where</th><th scope="col">Colors</th><th scope="col">Ratio</th><th scope="col">Verdict</th></tr></thead>
     <tbody>
       <tr><td>Original button lettering</td><td>#FFFFFF on #287262</td><td>5.72:1</td><td>Passes AA (4.5:1)</td></tr>
       <tr><td>Draft heading</td><td>edited draft</td><td>13.14:1</td><td>Passes AAA (7:1)</td></tr>
       <tr><td>Live page after redesign</td><td>—</td><td>measure again</td><td>Check reflow too</td></tr>
     </tbody>
   </table>
 </Section>
 <Section>
   <details className="ss-faq-item">
   <summary><h2>Repeat the review in the editor</h2></summary>
   <ol className="ss-flow">
     <li>Choose <strong>Try a sample</strong>, then <strong>Mark region</strong>. Open the pixel bounds and enter x 52, y 366, width 280 and height 78. Choose <strong>Apply region</strong>.</li>
     <li>For Foreground pixel, choose #FFFFFF inside the lettering. Our sample showed (87, 397). Your browser may list a different white pixel. For Background pixel, choose #287262 (52, 366). Set <strong>Text size</strong> to <strong>Normal</strong> to repeat the 5.72:1 check. Avoid blended shades along the letter edges.</li>
     <li>Open <strong>Edit draft</strong> and enter “Book a clinic visit” as the heading. Leave the other settings alone. Switch between <strong>Desktop</strong> and <strong>Mobile</strong>.</li>
   </ol>
   <p>Treat the first draft from website redesign AI as a starting point. Use the <a href="#editor">AI website redesigner</a> with your screenshot and compare the proposed wording with the action your page actually offers.</p>
   </details>
 </Section>
 {content.sections.map(s=>(s.steps || s.items) ? (
   <Section key={s.id} id={s.id}>
     <details className="ss-faq-item">
       <summary><h2>{s.title}</h2></summary>
       <p><CopyText text={s.body}/></p>
       <Points items={(s.steps ?? s.items ?? []).map(x=>({title:x.title,text:x.body}))}/>
     </details>
   </Section>
 ) : (
   <Section key={s.id} id={s.id} title={s.title}>
     <p><CopyText text={s.body}/></p>
   </Section>
 ))}
 {content.faq?.length?<Section title={t.faq}><Faq items={content.faq}/></Section>:null}
 <Section title="Redesign your screenshot" className="ss-closing">
   <p>Everything above is one loop: give a screenshot, check the wording, download the draft. Bring the page you actually want to change.</p>
   <a className="ss-primary" href="#editor">Choose a screenshot</a>
 </Section>
 </main><SiteFooter config={config}/></>
}
