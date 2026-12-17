import { payment } from './billing.mjs';
import config from '../lib/site-config.json';
const enc=new TextEncoder();
export const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export const secret=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
export const hash=async s=>b64(await crypto.subtle.digest('SHA-256',enc.encode(s)));
export const now=()=>Math.floor(Date.now()/1000);
export const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export const go=(location,cookie)=>new Response(null,{status:302,headers:{location,'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
const bake=(key,value,age)=>`${key}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Lax`;
const read=(r,key)=>r.headers.get('cookie')?.split(/;\s*/).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||'';
const fail=(error,status=400)=>json({error},status);
export async function event(db,{name,path,props,sid},server=false){
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(name||'')||(!server&&['purchase','refund','checkout_started'].includes(name)))return fail('invalid_event');
 const session=config.runtimePrivacy.analytics==='session' && typeof sid==='string' && /^[a-zA-Z0-9_-]{8,100}$/.test(sid);
 const safe={};
 for(const [k,v] of Object.entries(props||{}).slice(0,32)){
  if(!/^(retry|probe|where|reason|moment|offer|variant|tier|plan|product|amount_usd|currency|experiment|operation|capability|tool|format|duration|error|code|source|action|value|funnel|funnel_id|attempt_id|checkout_ref)$/.test(k)||(!session&&['attempt_id','checkout_ref'].includes(k)))continue;
  if(['number','boolean'].includes(typeof v)||typeof v==='string'&&/^[\w .:/-]{1,96}$/.test(v))safe[k]=v;
 }
 const route=typeof path==='string'&&/^\/[a-zA-Z0-9_/-]*$/.test(path)?path.slice(0,200):'/';
 await db.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind('evt_'+crypto.randomUUID().replaceAll('-','').slice(0,16),name,route,JSON.stringify(safe),new Date().toISOString(),session?sid:'').run();return json({ok:true});
}
async function login(r,env,url,ready){
 const db=env.DB,params=url.searchParams,redirect_uri=url.origin+'/api/auth/google/callback',bad=()=>go('/?sign_in=google_auth_failed',bake('oauth','',0));
 if(!ready)return go('/?sign_in=google_auth_not_configured');
 if(url.pathname.endsWith('/start')){
  const next=params.get('next')||params.get('returnTo')||'/',state=secret(),cookie=secret(),verifier=secret(),nonce=secret();
  const target=/^\/(?!\/)[a-zA-Z0-9_/?&=.-]*$/.test(next)?next:'/';
  await db.prepare('INSERT INTO auth_states VALUES(?,?,?,?,?,?)').bind(await hash(state),await hash(cookie),verifier,nonce,target,now()+600).run();
  return go('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri,scope:'openid email',response_type:'code',state,nonce,code_challenge:await hash(verifier),code_challenge_method:'S256'}),bake('oauth',cookie,600));
 }
 const saved=await db.prepare('DELETE FROM auth_states WHERE state_hash=? AND cookie_hash=? AND expires_at>? RETURNING *').bind(await hash(params.get('state')||''),await hash(read(r,'oauth')),now()).first();
 if(!saved||!params.get('code'))return bad();
 try{
 const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri,code:params.get('code'),code_verifier:saved.verifier,grant_type:'authorization_code'})}).then(res=>res.json());
 // ID token is received directly from Google's authenticated TLS token endpoint, never from the browser.
 const payload=JSON.parse(atob(token.id_token.split('.')[1].replaceAll('-','+').replaceAll('_','/')));
 if(!payload.sub||!payload.email||payload.email_verified!==true||payload.aud!==env.GOOGLE_CLIENT_ID||!['accounts.google.com','https://accounts.google.com'].includes(payload.iss)||payload.nonce!==saved.nonce||!(payload.exp>now()))return bad();
 const user=await db.prepare('INSERT INTO users(id,google_sub,email,created_at) VALUES(?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email RETURNING id').bind(crypto.randomUUID(),payload.sub,payload.email,now()).first();
 const key=secret(),ttl=30*86400;
 await db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').bind(await hash(key),user.id,'session',now()+ttl).run();
 return go(saved.next_path,bake('shipsite_session',key,ttl));
 }catch{return bad()}
}
export async function api(r,env){
 const url=new URL(r.url),p=url.pathname,db=env.DB,ready=!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET);
 const post=['/api/auth/logout','/api/pay/webhook','/api/_site/contact','/api/_site/events'].includes(p);
 if(r.method!==(post?'POST':'GET'))return fail('method_not_allowed',405);
 if(post&&p!='/api/pay/webhook'&&r.headers.get('origin')&&r.headers.get('origin')!==url.origin)return fail('invalid_origin',403);
 if(p.startsWith('/api/_site/')){
  if(Number(r.headers.get('content-length'))>24000)return fail('body_too_large',413);
  const data=await r.json().catch(()=>null);if(!data)return fail('invalid_json');
  if(p.endsWith('/events'))return event(db,data);
  const {email,message,name='',subject=''}=data;
  if(typeof email!=='string'||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254)return fail('invalid_email');
  if(typeof message!=='string'||!message.trim()||message.length>4000||typeof name!=='string'||name.length>100||typeof subject!=='string'||subject.length>150)return fail('invalid_message');
  const t=Math.floor(now()/600)*600;
  const bucket=await hash('contact:'+t+':'+r.headers.get('CF-Connecting-IP'));
  const count=await db.prepare('INSERT INTO rate_limits VALUES(?,?,1,?) ON CONFLICT(bucket_hash,window_start) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket,t,t+600).first();
  if(count.hits>12)return fail('rate_limited',429);
  await db.prepare('INSERT OR IGNORE INTO shipsite_contact_messages(id,request_key,email,name,subject,message,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),await hash(r.headers.get('Idempotency-Key')||crypto.randomUUID()),email,name,subject,message.trim(),now()).run();return json({ok:true});
 }
 if(p==='/api/auth/config')return json({sign_in_ready:ready});
 if(['/api/auth/google/start','/api/auth/google/callback'].includes(p))return login(r,env,url,ready);
 const key=await hash(read(r,'shipsite_session'));
 if(p==='/api/auth/logout'){
  await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(key).run();const response=json({ok:true});response.headers.set('Set-Cookie',bake('shipsite_session','',0));return response;
 }
 const user=await db.prepare('SELECT users.* FROM users JOIN sessions ON sessions.user_id=users.id WHERE token_hash=? AND expires_at>?').bind(key,now()).first();
 if(p==='/api/auth/me')return json({user:user?{id:user.id,email:user.email}:null});
 if(p.startsWith('/api/pay/'))return payment(r,env,user,url,ready);
 return fail('not_found',404);
}
