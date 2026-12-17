'use client'
import {useRef,useEffect,useState,type PointerEvent} from 'react'
import type {Box,Pixel} from './pixels'

type Labels={regionHelp:string;whole:string;apply:string;bounds:string;source:string;coords:string;mark:string}
export default function Region({canvas,box,choose,pick,labels:t}:{canvas:HTMLCanvasElement;box:Box;choose:(b:Box)=>void;pick:(p:Pixel)=>void;labels:Labels}){
 const ref=useRef<HTMLCanvasElement>(null)
 const [fields,setFields]=useState({x:String(box.x),y:String(box.y),w:String(box.w),h:String(box.h)})
 const [point,setPoint]=useState<{x:number;y:number}|null>(null)
 const [invalid,setInvalid]=useState(false)
 const drag=useRef<{x:number;y:number}|null>(null)
 const {width:W,height:H}=canvas
 const whole={x:0,y:0,w:W,h:H}
 useEffect(()=>{
 const c=ref.current!;const scale=Math.min(1,1400/W,1800/H);c.width=Math.max(1,Math.round(W*scale));c.height=Math.max(1,Math.round(H*scale));c.getContext('2d')!.drawImage(canvas,0,0,c.width,c.height)
 },[canvas,W,H])
 function update(b:Box){setFields({x:String(b.x),y:String(b.y),w:String(b.w),h:String(b.h)})}
 function commit(b:Box){setPoint(null);setInvalid(false);update(b);choose(b)}
 function pos(e:PointerEvent){const r=ref.current!.getBoundingClientRect();return {x:Math.min(W-1,Math.max(0,Math.floor((e.clientX-r.left)/r.width*W))),y:Math.min(H-1,Math.max(0,Math.floor((e.clientY-r.top)/r.height*H)))}}
 function rect(a:{x:number;y:number},b:typeof a){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x)+1,h:Math.abs(a.y-b.y)+1}}
 function value(){const b={x:+fields.x,y:+fields.y,w:+fields.w,h:+fields.h};return Object.values(fields).every(s=>/^\d+$/.test(s))&&b.x+b.w<=W&&b.y+b.h<=H&&b.w>0&&b.h>0?b:null}
 const shown=value()||box
 return <div className="source">
 <div className="source-scroll"><div className="selection">
 <canvas ref={ref} aria-label={t.source} role="img" style={{width:'100%',display:'block',touchAction:'none',cursor:'crosshair'}} onPointerDown={e=>{if(!e.isPrimary)return;drag.current=pos(e);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(e.isPrimary&&drag.current)update(rect(drag.current,pos(e)))}} onPointerCancel={()=>{drag.current=null;update(box)}} onPointerUp={e=>{
 if(!e.isPrimary||!drag.current)return
 const end=pos(e),b=rect(drag.current,end);drag.current=null
 if(b.w>1||b.h>1){commit(b);return}
 if(point){commit(rect(point,end));return}
 setPoint(end);update(b);const data=canvas.getContext('2d')!.getImageData(end.x,end.y,1,1).data
 pick({...end,count:1,hex:'#'+Array.from(data.slice(0,3),c=>c.toString(16).padStart(2,'0')).join('').toUpperCase()})
 }}/>
 <i aria-hidden="true" className="marquee" style={{position:'absolute',pointerEvents:'none',left:`${shown.x/W*100}%`,top:`${shown.y/H*100}%`,width:`${shown.w/W*100}%`,height:`${shown.h/H*100}%`}}/>
 </div></div>
 <details open={invalid||undefined}><summary>{t.coords} ({W} × {H})</summary><p>{t.regionHelp}</p>
 <div className="coordinates">{(['x','y','w','h'] as const).map((k,i)=><label key={k}>{t.mark.split('|')[i]}<input inputMode="numeric" data-id={'region-'+k} value={fields[k]} onChange={e=>{setFields({...fields,[k]:e.target.value});setPoint(null)}}/></label>)}</div>
 {invalid&&<p role="alert">{t.bounds}</p>}
 <div className="row"><button type="button" onClick={()=>{const b=value();if(!b)setInvalid(true);else commit(b)}}>{t.apply}</button><button type="button" onClick={()=>commit(whole)}>{t.whole}</button></div></details>
 </div>
}
