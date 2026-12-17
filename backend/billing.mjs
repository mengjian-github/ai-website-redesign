const TIERS={
 pro:{name:'Review Pro',amount:2000,interval:'month',reports:20,directions:1},
 'pro-year':{name:'Review Pro annual',amount:20000,interval:'year',reports:20,directions:1},
 studio:{name:'Studio',amount:5000,interval:'month',reports:80,directions:3},
 'studio-year':{name:'Studio annual',amount:50000,interval:'year',reports:80,directions:3}
};
const TEST_PRICES={pro:'price_1TBDdmDYUSpIMU4ThPpR13y9','pro-year':'price_1TBDdnDYUSpIMU4Tb8ERfFXz',studio:'price_1TBDdoDYUSpIMU4TqHLhTRhB','studio-year':'price_1TBDdoDYUSpIMU4TeKNSpIry'};
const publicPlans=Object.entries(TIERS).map(([id,t])=>({id,name:t.name,amount_usd:t.amount/100,interval:t.interval,reports:t.reports,directions:t.directions,annual:t.interval==='year',intro:id==='pro'?{amount_usd:10,periods:1}:null}));
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}});
const fail=(error,status=400)=>json({error},status);
const redirect=(location,status=303)=>new Response(null,{status,headers:{location,'cache-control':'no-store'}});
const cleanEmail=s=>typeof s==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s.toLowerCase():'';
const keyFor=env=>env.SHIPSITE_ENVIRONMENT==='preview'?env.PAYMENT_TEST_SECRET_KEY:env.PAYMENT_SECRET_KEY;
const priceFor=(env,tier)=>env[`STRIPE_PRICE_${tier.toUpperCase().replace('-','_')}`]||(env.SHIPSITE_ENVIRONMENT==='preview'?TEST_PRICES[tier]:'');
const liveKey=key=>String(key||'').startsWith('sk_live_')||String(key||'').startsWith('rk_live_');
function form(value,prefix='',out=new URLSearchParams()){
 if(value&&typeof value==='object'&&!Array.isArray(value))for(const [k,v] of Object.entries(value))form(v,prefix?`${prefix}[${k}]`:k,out);
 else if(Array.isArray(value))value.forEach((v,i)=>form(v,`${prefix}[${i}]`,out));
 else if(value!==undefined&&value!==null&&value!=='')out.set(prefix,String(value));
 return out;
}
async function stripe(env,path,method='GET',body){
 const key=keyFor(env);if(!key)throw new Error('not_connected');
 const r=await fetch(`https://api.stripe.com/v1/${path}`,{method,headers:{authorization:`Bearer ${key}`,...(body?{'content-type':'application/x-www-form-urlencoded'}:{})},body:body?form(body):undefined});
 const data=await r.json();if(!r.ok)throw new Error(data.error?.code||data.error?.message||'provider_error');return data;
}
async function userFor(env,user){if(!user?.email)return null;return env.DB.prepare('SELECT * FROM users WHERE email=?').bind(user.email).first();}
async function currentPlan(env,user){
 const row=await userFor(env,user);if(!row)return {signedIn:!!user,plan:'free',tier:'free',reports:0,directions:0,remaining:0};
 const sub=await env.DB.prepare("SELECT * FROM subscriptions WHERE user_id=? AND status IN ('active','trialing','past_due') ORDER BY created_at DESC LIMIT 1").bind(row.id).first();
 if(!sub)return {signedIn:true,plan:'free',tier:'free',reports:0,directions:0,remaining:0};
 const t=TIERS[sub.tier]||TIERS.pro;const period=new Date().toISOString().slice(0,7);
 const used=await env.DB.prepare("SELECT COALESCE(SUM(quantity),0) n FROM grants WHERE user_id=? AND period=?").bind(row.id,period).first();
 return {signedIn:true,plan:sub.tier,tier:sub.tier,status:sub.status,reports:t.reports,directions:t.directions,remaining:Math.max(0,t.reports-Number(used?.n||0)),periodEnd:sub.current_period_end};
}
async function checkout(r,env,user,url){
 const tier=url.searchParams.get('tier')||url.searchParams.get('plan')||'';
 if(!TIERS[tier])return fail('unknown_tier');if(!keyFor(env))return fail('not_connected',503);
 const price=priceFor(env,tier);if(!price)return fail('price_not_configured',503);
 const email=cleanEmail(user?.email)||cleanEmail(url.searchParams.get('email'));
 const existing=email?await env.DB.prepare('SELECT customer_id FROM users WHERE email=?').bind(email).first():null;
 const prior=email?await env.DB.prepare('SELECT COUNT(*) n FROM orders WHERE user_id IN (SELECT id FROM users WHERE email=?)').bind(email).first():null;
 const origin=env.NEXT_PUBLIC_SITE_URL||url.origin;
 const body={mode:'subscription',success_url:`${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${origin}/pricing/?checkout=cancelled`,line_items:[{price,quantity:1}],client_reference_id:env.SHIPSITE_PROJECT_ID,customer_email:existing?.customer_id?undefined:email||undefined,customer:existing?.customer_id||undefined,metadata:{shipsite_project_id:env.SHIPSITE_PROJECT_ID,shipsite_tier_id:tier},subscription_data:{metadata:{shipsite_project_id:env.SHIPSITE_PROJECT_ID,shipsite_tier_id:tier}},allow_promotion_codes:false};
 if(tier==='pro'&&env.STRIPE_INTRO_COUPON&&!Number(prior?.n))body.discounts=[{coupon:env.STRIPE_INTRO_COUPON}];
 try{
  const session=await stripe(env,'checkout/sessions','POST',body);
  await recordEvent(env,'checkout_started',{tier,offer:tier==='pro'?'pro-intro':tier,mode:liveKey(keyFor(env))?'live':'test'});
  return redirect(session.url);
 }catch(e){return fail(e.message==='not_connected'?'not_connected':'checkout_unavailable',503);}
}
async function recordEvent(env,name,props={}){try{await env.DB.prepare('INSERT INTO shipsite_events(event,props_json,created_at) VALUES(?,?,?)').bind(name,JSON.stringify(props),Date.now()).run();}catch{}}
async function verifyStripeSignature(raw,header,secret){
 const parts=Object.fromEntries(String(header||'').split(',').map(x=>x.split('=')));const timestamp=Number(parts.t);if(!timestamp||!parts.v1||Math.abs(Date.now()/1000-timestamp)>300)return false;
 const digest=await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(`${timestamp}.${raw}`));
 const expected=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');return expected.length===parts.v1.length&&expected===parts.v1;
}
async function webhook(r,env){
 const secret=env.SHIPSITE_ENVIRONMENT==='preview'?env.STRIPE_TEST_WEBHOOK_SECRET:env.STRIPE_WEBHOOK_SECRET;if(!secret)return fail('not_connected',503);
 const raw=await r.text();if(!await verifyStripeSignature(raw,r.headers.get('stripe-signature'),secret))return fail('invalid_signature',400);
 let event;try{event=JSON.parse(raw);}catch{return fail('invalid_json',400)}
 if(event.livemode!==(env.SHIPSITE_ENVIRONMENT!=='preview'))return fail('wrong_mode',400);
 const id=event.id;try{await env.DB.prepare('INSERT INTO webhook_events(id,created_at) VALUES(?,?)').bind(id,Date.now()).run();}catch{return json({received:true,duplicate:true});}
 try{
  const object=event.data?.object||{};
  if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
   const session=object;const tier=session.metadata?.shipsite_tier_id||session.subscription&&await subscriptionTier(env,session.subscription);if(!TIERS[tier])throw new Error('unknown_tier');
   const email=cleanEmail(session.customer_details?.email||session.customer_email);if(!email)throw new Error('missing_email');
   const uid=crypto.randomUUID();await env.DB.prepare('INSERT INTO users(id,email,customer_id,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET customer_id=excluded.customer_id').bind(uid,email,session.customer||'',Date.now()).run();
   const user=await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
   const total=Number(session.amount_total||0)/100;await env.DB.prepare('INSERT INTO orders(id,user_id,tier,amount_usd,period,status,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status').bind(session.id,user.id,tier,total,TIERS[tier].interval,'paid',Date.now()).run();
   if(session.subscription)await syncSubscription(env,user.id,await stripe(env,`subscriptions/${session.subscription}`),tier);
   await recordEvent(env,'purchase',{tier,amount_usd:total,mode:event.livemode?'live':'test'});
  }else if(event.type==='customer.subscription.updated'||event.type==='customer.subscription.deleted'){
   const sub=object;const tier=await subscriptionTier(env,sub.id,sub);const user=await env.DB.prepare('SELECT id FROM users WHERE customer_id=?').bind(sub.customer).first();if(user&&TIERS[tier])await syncSubscription(env,user.id,sub,tier);
  }else if(event.type==='charge.refunded'){
   const charge=object;const order=await env.DB.prepare("SELECT * FROM orders WHERE id IN (SELECT id FROM orders WHERE status='paid') ORDER BY created_at DESC LIMIT 1").first();
   if(order){await env.DB.prepare("UPDATE orders SET status='refunded' WHERE id=?").bind(order.id).run();await env.DB.prepare("UPDATE subscriptions SET status='refunded' WHERE user_id=?").bind(order.user_id).run();await recordEvent(env,'refund',{tier:order.tier,amount_usd:Number(charge.amount_refunded||0)/100});}
  }
  return json({received:true});
 }catch(e){return fail(e.message||'processing_failed',500);}
}
async function subscriptionTier(env,id,sub){if(sub?.metadata?.shipsite_tier_id)return sub.metadata.shipsite_tier_id;const value=sub||await stripe(env,`subscriptions/${id}`);return value.metadata?.shipsite_tier_id||Object.entries(TIERS).find(([tier])=>value.items?.data?.[0]?.price?.id===priceFor(env,tier))?.[0]||'';}
async function syncSubscription(env,uid,sub,tier){
 const end=(sub.current_period_end||0)*1000;await env.DB.prepare('INSERT INTO subscriptions(id,user_id,tier,status,current_period_end,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET tier=excluded.tier,status=excluded.status,current_period_end=excluded.current_period_end').bind(sub.id,uid,tier,sub.status,end,Date.now()).run();
}
function page(title,text,href='/'){return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${title}</title><body style="font:18px system-ui;max-width:620px;margin:10vh auto;padding:24px;color:#003f59;background:#f5f8fb"><main><h1>${title}</h1><p>${text}</p><p><a style="color:#003f59;font-weight:700" href="${href}">Return to AI Website Redesign</a></p></main></body></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});}
async function paymentReturn(env,url,user){
 const sid=url.searchParams.get('session_id');let message='Checkout was received. Your plan becomes available after the verified payment notification.';let title='Checkout received';
 if(sid&&keyFor(env))try{const session=await stripe(env,`checkout/sessions/${encodeURIComponent(sid)}`);if(session.payment_status==='paid'){title='Thank you';message='Payment was received. Sign in with the checkout email to use your enhanced report allowance.';}}catch{}
 return page(title,message,user?'/account/':'/');
}
export async function payment(r,env,user,url){
 const p=url.pathname;
 if(p==='/api/pay/plan'){
  if(r.method!=='GET')return fail('method_not_allowed',405);
  return json({...(await currentPlan(env,user)),plans:publicPlans},200,{'cache-control':'no-store'});
 }
 if(p==='/api/pay/status'){
  const key=keyFor(env);return json({ready:!!key,keysBound:!!key,mode:liveKey(key)?'live':key?'test':'setup',project:env.SHIPSITE_PROJECT_ID,products:Object.fromEntries(Object.keys(TIERS).map(t=>[t,priceFor(env,t)]))});
 }
 if(p==='/api/pay/checkout')return checkout(r,env,user,url);
 if(p==='/api/pay/return')return paymentReturn(env,url,user);
 if(p==='/api/pay/webhook')return webhook(r,env);
 if(p==='/api/pay/portal'){
  if(r.method!=='GET')return fail('method_not_allowed',405);const row=await userFor(env,user);if(!row?.customer_id)return fail('no_customer',404);
  try{const session=await stripe(env,'billing_portal/sessions','POST',{customer:row.customer_id,return_url:env.NEXT_PUBLIC_SITE_URL||url.origin});return redirect(session.url);}catch{return fail('portal_unavailable',503);}
 }
 return fail('not_found',404);
}
