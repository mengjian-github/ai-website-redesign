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
 {content.sections.map(s=><Section key={s.id} id={s.id} title={s.title}><p><CopyText text={s.body}/></p>{s.steps&&<Points items={s.steps.map(x=>({title:x.title,text:x.body}))}/>}{s.items&&<Points items={s.items.map(x=>({title:x.title,text:x.body}))}/>}</Section>)}
 {content.faq?.length?<Section title={t.faq}><Faq items={content.faq}/></Section>:null}
 <Section><a className="quiet return-editor" href="#editor">{t.choose}</a></Section>
 </main><SiteFooter config={config}/></>
}
