export type Box={x:number;y:number;w:number;h:number}
export type Pixel={hex:string;x:number;y:number;count:number}
export type Draft={heading:string;body:string;ink:string;fill:string;font:string;layout:string;spacing:string;action:string}
export function sample(text:string[]){
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=700
 const g=canvas.getContext('2d')!
 function block(x:number,y:number,w:number,h:number,c:string){g.fillStyle=c;g.fillRect(x,y,w,h)}
 function put(i:number,x:number,y:number,size:number,c='#123631'){g.fillStyle=c;g.font=`bold ${size}px Arial`;g.fillText(text[i],x,y)}
 block(0,0,1080,700,'#FFFFFF');put(0,52,64,36);put(1,640,62,22);put(2,904,62,22)
 block(0,112,1080,410,'#CEE9E1');put(3,50,252,64);put(4,52,312,26);block(52,366,280,78,'#287262');put(5,84,417,28,'#FFFFFF')
 g.fillStyle='#EAAAB7';g.beginPath();g.arc(828,310,170,0,Math.PI*2);g.fill();block(805,221,46,180,'#FFFFFF');block(738,288,180,46,'#FFFFFF');put(6,52,610,35);put(7,52,658,24)
 return canvas
}
export async function decode(f:File){
 if(!/^image\/(png|jpeg|webp)$/.test(f.type))throw Error()
 const src=URL.createObjectURL(f),im=new Image()
 try{
 im.src=src;await im.decode()
 const w=im.naturalWidth,h=im.naturalHeight
 if(!w||!h||w*h>16000000||Math.max(w,h)>16384)throw Error('size')
 const c=document.createElement('canvas');c.width=w;c.height=h
 const ctx=c.getContext('2d',{willReadFrequently:true})!;ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0);return c
 }finally{URL.revokeObjectURL(src)}
}
function hex(n:number){return '#'+n.toString(16).padStart(6,'0').toUpperCase()}
export function scan(c:HTMLCanvasElement,b:Box){
 const buf=c.getContext('2d')!.getImageData(b.x,b.y,b.w,b.h).data
 // Keep an actual pixel per RGB bin, plus exact dark and light endpoints.
 const map=new Map<number,Pixel>();let dark=Infinity,light=-1,lo=0,hi=0
 function read(i:number){return {hex:hex((buf[i]<<16)+(buf[i+1]<<8)+buf[i+2]),x:b.x+(i/4)%b.w,y:b.y+Math.floor(i/4/b.w),count:1}}
 for(let i=0;i<buf.length;i+=4){const r=buf[i],g=buf[i+1],v=buf[i+2],key=(r>>3)*1024+(g>>3)*32+(v>>3),L=r*3+g*6+v
 const p=map.get(key);if(p)p.count++;else map.set(key,read(i));if(L<dark){dark=L;lo=i}if(L>light){light=L;hi=i}}
 const colors=Array.from(map.values()).sort((a,b)=>b.count-a.count).slice(0,62)
 for(const p of [read(lo),read(hi)])if(!colors.some(a=>a.hex===p.hex))colors.push(p)
 return colors
}
export const valid=(s:string)=>/^#[a-f0-9]{6}$/i.test(s)
function lum(s:string){const [r,g,b]=[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
export function contrast(a:string,b:string){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
export function ratio(a:string,b:string){return `${Number(contrast(a,b).toFixed(2))}:1`}
export function theme(colors:Pixel[]){const fill=colors[0].hex;let ink=colors.reduce((best,p)=>contrast(fill,p.hex)>contrast(fill,best)?p.hex:best,fill);if(contrast(fill,ink)<4.5)ink=contrast(fill,'#000000')>4.5?'#000000':'#FFFFFF';return {fill,ink}}
export const tokens=(d:Draft,p:Pixel[])=>`:root {\n  --ink: ${d.ink};\n  --fill: ${d.fill};\n  --font: ${d.font==='serif'?'Georgia, serif':'Arial, sans-serif'};\n  --space: ${d.spacing==='roomy'?'2rem':'1rem'};\n${p.slice(0,6).map((v,i)=>`  --sample-${i+1}: ${v.hex};`).join('\n')}\n}`
const safe=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
export function html(d:Draft,p:Pixel[]){return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(d.heading)}</title><style>${tokens(d,p)}
body{margin:0;background:var(--fill);color:var(--ink);font:1.125rem/1.55 var(--font);overflow-wrap:anywhere}main{padding:calc(var(--space)*2) var(--space);max-width:65rem;margin:auto;display:grid;gap:var(--space);align-items:center}h1{font-size:clamp(2rem,5vw,4rem);line-height:1.08;margin:0}p{margin:0 0 var(--space);white-space:pre-wrap}strong{display:inline-block;background:var(--ink);color:var(--fill);padding:.65em 1em;border-radius:.35em}${d.layout==='split'?'@media(min-width:640px){main{grid-template-columns:1fr 1fr}}':''}</style><main><h1>${safe(d.heading)}</h1><div><p>${safe(d.body)}</p><strong>${safe(d.action)}</strong></div></main></html>`}
