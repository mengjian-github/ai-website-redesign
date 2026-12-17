import {now,json,b64,hash} from './api.mjs';
const enc = new TextEncoder();
function monthWindow(anchor, time) {
 const start = new Date(anchor*1000), today = new Date(time*1000);
 let offset = (today.getUTCFullYear()-start.getUTCFullYear())*12 + today.getUTCMonth()-start.getUTCMonth();
 function edge(n) {
  const d = new Date(start);
  d.setUTCMonth(start.getUTCMonth()+n+1,0);
  d.setUTCDate(Math.min(d.getUTCDate(),start.getUTCDate()));
  return d.getTime()/1000;
 }
 if(edge(offset)>time)offset--;
 return [edge(offset),edge(offset+1)];
}
const limits = (n,d)=>({enhanced_exports_per_month:n,directions_per_report:d});
export async function allowance(r,db,user,url) {
 const claim=url.searchParams.get('claim')==='1', browser=r.headers.get('X-Browser-Id');
 if(claim){
  if((r.headers.get('Origin')||url.origin)!==url.origin||r.headers.get('Sec-Fetch-Site')!=='same-origin'||!['purchase','restore'].includes(r.headers.get('X-Claim-Intent')))return json({error:'invalid_claim_origin'},403);
  if(!/^[A-Za-z0-9_-]{43}$/.test(browser||''))return json({error:'invalid_browser_id'},400);
 }
 const t=now();
 const plan=user && await db.prepare("SELECT * FROM plans WHERE user_id=? AND paid_until>? AND refunded_at IS NULL AND status IN ('active','canceling','cancelled','canceled')").bind(user.id,t).first();
 if(!plan)return json({tier:'free',limits:limits(0,0),period_end:null,renewal_at:null,unallocated:0,grant:null});
 const [start,end]=monthWindow(plan.anchor_at,t), exp=Math.min(end,plan.paid_until);
 const studio=plan.tier.startsWith('studio'), count=studio?80:20, directions=studio?3:1;
 let grant=null;
 if(claim){
  const digest=await hash(browser);
  const k=await db.prepare('SELECT kid FROM quota_keys WHERE active=1').first();
  if(!k)return json({error:'quota_unavailable'},503);
  await db.prepare(`INSERT OR IGNORE INTO quota_batches(id,user_id,period_start,expires_at,browser_hash,tier,amount,directions,kid,issued_at)
   SELECT ?,?,?,?,?,?,remaining,?,?,? FROM (SELECT ?-COALESCE(SUM(amount),0) AS remaining FROM quota_batches WHERE user_id=? AND period_start=?) WHERE remaining>0 AND EXISTS (SELECT 1 FROM plans WHERE user_id=? AND refunded_at IS NULL AND paid_until>? AND tier=?)`)
   .bind(crypto.randomUUID(),user.id,start,exp,digest,plan.tier,directions,k.kid,t,count,user.id,start,user.id,t,plan.tier).run();
  const batch=await db.prepare('SELECT b.*,k.private_jwk FROM quota_batches b JOIN quota_keys k USING(kid) WHERE user_id=? AND period_start=? AND browser_hash=? AND expires_at>?').bind(user.id,start,digest,t).first();
  if(batch){
   const {kid}=batch;
   const key=await crypto.subtle.importKey('jwk',JSON.parse(batch.private_jwk),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
   const claims={sub:user.id,browser_hash:digest,batch_id:batch.id,tier:batch.tier,count:batch.amount,directions:batch.directions,period_start:start,exp:batch.expires_at,kid};
   const payload=[{alg:'ES256',kid},claims].map(v=>b64(enc.encode(JSON.stringify(v)))).join('.');
   grant=payload+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(payload)));
  }
 }
 const {allocated}=await db.prepare('SELECT COALESCE(SUM(amount),0) AS allocated FROM quota_batches WHERE user_id=? AND period_start=?').bind(user.id,start).first();
 return json({tier:plan.tier,limits:limits(count,directions),period_end:exp,renewal_at:plan.renewal_at,unallocated:Math.max(0,count-allocated),grant});
}
