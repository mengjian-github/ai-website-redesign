'use client'
import {useState} from 'react'
import type {UiStrings} from '@/lib/ui-strings'
import Region from './Region'
import {scan,theme,contrast,ratio,tokens,html,valid,type Box,type Pixel} from './pixels'

export default function Workspace({canvas,name,sample,t,reset}:{canvas:HTMLCanvasElement;name:string;sample:boolean;t:UiStrings;reset:()=>void}){
 const full={x:0,y:0,w:canvas.width,h:canvas.height}
 const [box,setBox]=useState(full),[colors,setColors]=useState(()=>scan(canvas,full))
 const [region,setRegion]=useState(t.full),[mark,setMark]=useState(false),[editing,edit]=useState(false),[mobile,narrow]=useState(false),[open,downloads]=useState(false)
 const [draft,update]=useState(()=>({...theme(colors),heading:sample?t.exampleHeading:t.genericHeading,body:sample?t.exampleBody:t.genericBody,action:sample?t.sampleAction:t.genericAction,layout:'split',font:'sans',spacing:'roomy'}))
 function best(p:Pixel[]){return p.reduce((a,b)=>contrast(a.hex,p[0].hex)>contrast(b.hex,p[0].hex)?a:b)}
 const [fg,F]=useState(()=>best(colors)),[bg,B]=useState(colors[0]),[use,size]=useState<'unknown'|'large'|'normal'>('unknown')
 const [pairs,save]=useState<{text:string;priority:number}[]>([])
 function apply(b:Box){const p=scan(canvas,b);setBox(b);setColors(p);F(best(p));B(p[0]);size('unknown');setRegion(b.w===canvas.width&&b.h===canvas.height?t.full:t.area)}
 function pick(p:Pixel){setColors([p,...colors.filter(x=>x.hex!==p.hex)]);F(p)}
 const r=contrast(fg.hex,bg.hex),target=use==='large'?3:4.5,priority=use==='unknown'?1:r<target?0:2
 const verdict=priority===1?t.uncertain:priority===0?t.fail:t.pass
 const pos=(p:Pixel)=>`${p.hex} (${p.x}, ${p.y})`
 const pair=`${region || t.area} [${box.x}, ${box.y}, ${box.w} × ${box.h}]\n${t.fg}: ${pos(fg)} / ${t.bg}: ${pos(bg)}\n${ratio(fg.hex,bg.hex)} — ${t[use]}${use==='unknown'?'':` (${t.threshold} ${target}:1)`}. ${verdict} ${priority===1?'':priority===0?t.adviceFail:t.advicePass}`
 const ok=valid(draft.ink)&&valid(draft.fill),dr=ok?contrast(draft.ink,draft.fill):0
 const report=[t.checklist,name,`${canvas.width} × ${canvas.height}`,draft.heading,...(pairs.length?pairs.map((a,i)=>`${i+1}. ${a.text}`):[t.unverified]),`${t.draftRatio}: ${draft.ink} / ${draft.fill} ${ratio(draft.ink,draft.fill)}. ${dr<4.5?t.adviceFail:t.advicePass}`,t.checkWidth].join('\n\n')
 function color(id:'fg'|'bg',value:Pixel,set:(p:Pixel)=>void){return <label><span><i style={{background:value.hex}}/>{t[id]}</span><select id={id} value={value.hex} onChange={e=>set(colors.find(c=>c.hex===e.target.value)!)}>{colors.map(c=><option key={c.hex} value={c.hex}>{pos(c)}</option>)}</select></label>}
 function field(k:'heading'|'body'|'action'|'ink'|'fill'){const props={id:k,value:draft[k],maxLength:k==='body'?800:150,onChange:(e:{target:{value:string}})=>update({...draft,[k]:e.target.value})};return <label key={k}>{t[k]}{k==='body'?<textarea {...props}/>:<input {...props}/>}{(k==='ink'||k==='fill')&&!valid(draft[k])&&<small role="alert">{t.hexError}</small>}</label>}
 function select(k:'font'|'spacing'|'layout',list:('sans'|'serif'|'roomy'|'compact'|'stack'|'split')[]){return <label>{t[k]}<select id={k} value={draft[k]} onChange={e=>update({...draft,[k]:e.target.value})}>{list.map(v=><option key={v} value={v}>{t[v]}</option>)}</select></label>}
 const [exported,setExported]=useState(false)
 const dl=(filename:string,mime:string,text:string,label:string)=><a href={`data:${mime};charset=utf-8,${encodeURIComponent(text)}`} download={filename} onClick={()=>setExported(true)}>{label}</a>
 return <div className="workspace" data-tool-output="redesign">
 <div className="row head"><strong>{name} ({canvas.width} × {canvas.height})</strong><button className="link" onClick={reset}>{t.restart}</button></div>
 <div className="row tools"><button aria-expanded={mark} onClick={()=>setMark(!mark)}>{mark?t.closeRegion:t.mark}</button><button id="edit" aria-expanded={editing} onClick={()=>edit(!editing)}>{editing?t.done:t.edit}</button>{(['desktop','mobile'] as const).map(k=><button key={k} id={k} aria-pressed={mobile===(k==='mobile')} onClick={()=>narrow(k==='mobile')}>{t[k]}</button>)}<button className="solid" aria-expanded={open} onClick={()=>downloads(!open)}>{t.downloads}</button></div>
 {open&&<div className="row files">{ok?<>{dl('design-tokens.css','text/css',tokens(draft,colors),t.css)}{dl('redesign.html','text/html',html(draft,colors),t.html)}{dl('review-checklist.txt','text/plain',report,t.txt)}</>:<p role="alert">{t.downloadHelp}</p>}</div>}
 {exported&&<p role="status">Was the export useful? <a href="/contact/">Share feedback</a></p>}
 <div className="bench">
 <div className="original">
 <Region canvas={canvas} box={box} choose={apply} pick={pick} labels={{...t,mark:t.markModes}}/>
 <div className="palette" data-palette="">{colors.slice(0,5).map(c=><span key={c.hex}><i style={{background:c.hex}}/>{c.hex}</span>)}</div>
 {mark&&<div className="stack"><label>{t.region}<input id="region" value={region} onChange={e=>setRegion(e.target.value)} maxLength={100}/></label><div className="two">{color('fg',fg,F)}{color('bg',bg,B)}</div>
 <label>{t.use}<select id="use" value={use} onChange={e=>size(e.target.value as typeof use)}>{(['unknown','normal','large'] as const).map(v=><option key={v} value={v}>{t[v]}</option>)}</select></label>
 <div aria-live="polite"><strong data-ratio="">{ratio(fg.hex,bg.hex)}</strong> {r===1?t.same:''} {verdict}</div><div className="row"><button onClick={()=>save([...pairs,{text:pair,priority}].sort((a,b)=>a.priority-b.priority))}>{t.pair}</button><button onClick={()=>{update({...draft,ink:fg.hex,fill:bg.hex});edit(true)}}>{t.pick}</button></div>
 {pairs.length>0&&<div aria-live="polite"><strong>{t.saved} ({pairs.length})</strong><ol>{pairs.map((p,i)=><li key={i}>{p.text} <button className="link" onClick={()=>save(pairs.filter((_,j)=>i!==j))}>{t.remove}</button></li>)}</ol></div>}</div>}
 </div>
 <div className="proposal">
 <div data-draft="" className={`proof ${mobile?'phone':''} ${draft.layout} ${draft.spacing}`} style={{background:ok?draft.fill:undefined,color:ok?draft.ink:undefined,fontFamily:draft.font==='serif'?'Georgia,serif':'Arial,sans-serif'}}><strong>{draft.heading}</strong><div><p>{draft.body}</p><span style={{background:ok?draft.ink:undefined,color:ok?draft.fill:undefined}}>{draft.action}</span></div></div>
 {ok&&<p>{t.draftRatio}: <strong>{ratio(draft.ink,draft.fill)}</strong> {dr<4.5?t.adviceFail:''}</p>}
 {editing&&<div className="stack"><small>{t.copyHint}</small>{field('heading')}{field('body')}{field('action')}<div className="two">{field('ink')}{field('fill')}{select('font',['sans','serif'])}{select('spacing',['roomy','compact'])}{select('layout',['split','stack'])}</div></div>}
 </div></div></div>
}
