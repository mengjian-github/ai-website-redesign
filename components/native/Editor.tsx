'use client'
import {useState} from 'react'
import {ToolFrame,Dropzone} from '@/components/Layout'
import type {UiStrings} from '@/lib/ui-strings'
import Workspace from './Workspace'
import {decode,sample} from './pixels'
export default function Editor({t}:{t:UiStrings}){
 const [over,setOver]=useState(false),[working,busy]=useState(false),[error,fail]=useState(''),[image,set]=useState<{canvas:HTMLCanvasElement;name:string;sample:boolean}|null>(null)
 async function start(f?:File){
  if(working)return
  busy(true);fail('');setOver(false)
  try{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   const canvas=f?await decode(f):sample(t.example.split('|'))
   set({canvas,name:f?.name||t.sampleName,sample:!f})
  }catch(e){fail(e instanceof Error&&e.message==='size'?t.tooBig:t.bad)}finally{busy(false)}
 }
 return <div data-capability="redesign" data-operation="redesign" data-state={working?'working':image?'success':error?'error':'idle'} data-error={error?'image_invalid':undefined}><ToolFrame label={t.brand} state={working?'working':image?'success':error?'error':'idle'} error={error?'image_invalid':undefined}>
 {image?<Workspace {...image} t={t} reset={()=>set(null)}/>:<div onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(false)}} onDrop={e=>{e.preventDefault();setOver(false);if(e.dataTransfer.files.length)void start(e.dataTransfer.files[0])}}>
 <Dropzone over={over} className="capture">
 <svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="8" width="54" height="46" rx="6"/><path d="M6 21h52M32 46V29m-7 7 7-7 7 7"/><circle cx="14" cy="15" r="1"/><circle cx="21" cy="15" r="1"/></svg>
 <strong>{t.drop}</strong>
 <label className="file-label ss-primary" htmlFor="screenshot">{t.choose}</label>
 <input className="screenshot-input" data-tool-input="file" type="file" aria-label={t.choose} id="screenshot" accept="image/png,image/jpeg,image/webp" disabled={working} onChange={e=>{const f=e.target.files?.[0];if(f)void start(f);e.target.value=''}}/>
 {working&&<p role="status">{t.loading}</p>}
 {error&&<p role="alert">{error}</p>}
 <small>{t.local}</small>
 <button className="quiet" id="sample" disabled={working} onClick={()=>start()}>{t.try}</button>
 </Dropzone></div>}
 </ToolFrame></div>
}
