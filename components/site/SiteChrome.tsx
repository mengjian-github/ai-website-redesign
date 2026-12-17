import {Header,Footer} from '@/components/Layout'
import {AccountArea} from '@/components/AccountArea'
import type {NativeRouteProps} from '@/components/native/registry'
import {uiStringsFor} from '@/lib/ui-strings'
type Props=Pick<NativeRouteProps,'config'|'route'>
function Brand({config}:Pick<Props,'config'>){return <a className="brand" href="/">{config.brandLogo&&<img src={config.brandLogo} width="36" height="36" alt=""/>}{uiStringsFor(config.language).brand}</a>}
export function SiteHeader({config,route}:Props){const t=uiStringsFor(config.language);return <><a className="skip" href="#main">{t.skip}</a><Header menuLabel={t.menu} brand={<Brand config={config}/>} links={config.nav.map(l=><a key={l.href} href={l.href} aria-current={route.path===l.href?'page':undefined}>{l.label}</a>)} actions={<AccountArea/>}/></>}
export function SiteFooter({config}:Pick<Props,'config'>){return <Footer smallprint={config.footerNote}><Brand config={config}/>{config.footerGroups?.map(group=><div key={group.title} className="foot"><strong>{group.title}</strong>{group.links.map(l=><a key={l.href} href={l.href}>{l.label}</a>)}</div>)}</Footer>}
