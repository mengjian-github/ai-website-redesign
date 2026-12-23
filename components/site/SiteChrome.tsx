'use client'
import {SiteEvents} from '../SiteEvents'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useEffect,useState} from 'react'
import type {Route,SiteConfig} from '@/lib/site-config'
import {uiStringsFor} from '@/lib/ui-strings'
import {AccountArea} from '../AccountArea'

export function SiteHeader({config,route,routePath,currentPath}:{config:SiteConfig;route?:Route;routePath?:string;currentPath?:string}){
 const pathname=usePathname()
 const path=currentPath||routePath||pathname||route?.path||'/'
 const [open,setOpen]=useState(false)
 useEffect(()=>setOpen(false),[path])
 const t=uiStringsFor(config.language)
 const nav=config.nav.filter(item=>item.href!=='/')
 return <header className="site-header">
   <SiteEvents />
  <a className="skip-link" href="#main">{t.skip}</a>
  <div className="header-inner">
   <Link className="brand" href="/" aria-label={`${config.brandName} ${t.home}`}><img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width="40" height="40"/><span>{config.brandName}</span></Link>
   <nav className="desktop-nav" aria-label={t.primaryNav}>{nav.map(item=><Link key={item.href} href={item.href} aria-current={path===item.href?'page':undefined}>{item.label}</Link>)}</nav>
   <a className="header-editor" href="/#editor">{t.choose}</a>
   <AccountArea className="header-account"/>
   <button className="menu-button" type="button" aria-expanded={open} aria-controls="mobile-menu" aria-label={open?t.closeMenu:t.openMenu} onClick={()=>setOpen(value=>!value)}><span aria-hidden="true">{open?'×':'☰'}</span><span>{t.menu}</span></button>
  </div>
  {open?<nav id="mobile-menu" className="mobile-menu" aria-label={t.mobileNav}>{nav.map(item=><Link key={item.href} href={item.href} aria-current={path===item.href?'page':undefined}>{item.label}</Link>)}<AccountArea layout="list" className="mobile-account"/></nav>:null}
 </header>
}

export function SiteFooter({config}:{config:SiteConfig}){
 const t=uiStringsFor(config.language)
 const groups=config.footerGroups??[]
 return <footer className="site-footer"><div className="footer-inner">
  <div className="footer-brand"><Link className="brand" href="/"><img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width="40" height="40"/><span>{config.brandName}</span></Link><p>{config.footerNote}</p></div>
  <div className="footer-groups">{groups.map(group=><nav key={group.title} aria-label={group.title}><h2>{group.title}</h2>{group.links.map(link=><Link key={link.href} href={link.href}>{link.label}</Link>)}</nav>)}</div>
  <div className="footer-small"><p>© 2026 {config.brandName}. {t.copyright}</p><a href="https://shipsite.ai" rel="nofollow">{t.builtWith}</a></div>
 </div></footer>
}
