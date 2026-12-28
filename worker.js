const ALLOWED_ORIGINS = new Set(["https://dadaxonovtolibjon11-art.github.io","http://localhost:8788","http://127.0.0.1:8788"]);
const MODULES=["Trend AI","Scalping AI","News AI","Technical AI","Price Action AI","Volatility AI","Risk Guard AI"];
const TIMEFRAMES=["1m","5m","15m","30m","1h","4h","1d"];
const APP="https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/";
function cors(origin){return {"Access-Control-Allow-Origin":ALLOWED_ORIGINS.has(origin)?origin:"https://dadaxonovtolibjon11-art.github.io","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};}
function json(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...cors(origin)}});}
function auth(req,env){return Boolean(env.MT5_BRIDGE_TOKEN)&&req.headers.get("Authorization")==="Bearer "+env.MT5_BRIDGE_TOKEN;}
function appAuth(req,env){return Boolean(env.APP_ACCESS_TOKEN)&&req.headers.get("Authorization")==="Bearer "+env.APP_ACCESS_TOKEN;}
async function rateLimit(req,env,scope,limit=6){
 if(!env.MT5_DATA)return false;
 const ip=req.headers.get("CF-Connecting-IP")||"unknown";
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));
 const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("").slice(0,24);
 const minute=Math.floor(Date.now()/60000),key="rate:"+scope+":"+hash+":"+minute;
 const count=Number(await env.MT5_DATA.get(key)||"0");
 if(count>=limit)return false;
 await env.MT5_DATA.put(key,String(count+1),{expirationTtl:120});
 return true;
}
async function readBody(req,maxBytes=1000000){
 const declared=Number(req.headers.get("Content-Length")||0);
 if(declared>maxBytes)return null;
 try{
  const raw=await req.text();
  if(new TextEncoder().encode(raw).length>maxBytes)return null;
  return JSON.parse(raw);
 }catch{return null;}
}
function timeframe(s){return TIMEFRAMES.includes(s)?s:null;}
function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
function utcDate(d){return d.toISOString().slice(0,10);}
async function economicCalendar(env){
 const key=env.TRADING_ECONOMICS_API_KEY;
 if(!key)return {available:false,provider:"Trading Economics",events:[],message:"TRADING_ECONOMICS_API_KEY sozlanmagan."};
 const now=Date.now(),from=utcDate(new Date(now-86400000)),to=utcDate(new Date(now+2*86400000));
 const cacheKey="news:te:"+from+":"+to;
 if(env.MT5_DATA){try{const cached=await env.MT5_DATA.get(cacheKey);if(cached){const value=JSON.parse(cached);if(value&&value.available&&Array.isArray(value.events))return {...value,cached:true};}}catch{}}
 const url="https://api.tradingeconomics.com/calendar/country/All/"+from+"/"+to+"?c="+encodeURIComponent(key)+"&f=json";
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(10000),headers:{"Accept":"application/json"}});
  if(!response.ok)return {available:false,provider:"Trading Economics",events:[],message:"Economic calendar HTTP "+response.status};
  const raw=await response.json();
  if(!Array.isArray(raw))return {available:false,provider:"Trading Economics",events:[],message:"Calendar javobi noto‘g‘ri formatda."};
  const events=raw.filter(e=>Number(e.Importance)>=2&&(/united states/i.test(String(e.Country||""))||String(e.Currency||"").toUpperCase()==="USD"))
   .map(e=>({time:String(e.Date||""),timestamp:Date.parse(String(e.Date||"")),country:String(e.Country||""),event:String(e.Event||e.Category||""),importance:Number(e.Importance),date_span:String(e.DateSpan||"0"),currency:String(e.Currency||"USD"),forecast:String(e.Forecast||""),previous:String(e.Previous||""),actual:String(e.Actual||""),source:"Trading Economics"}))
   .filter(e=>Number.isFinite(e.timestamp)&&e.event).sort((a,b)=>a.timestamp-b.timestamp).slice(0,100);
  const value={available:true,provider:"Trading Economics",updated_at:new Date().toISOString(),window_utc:{from,to},events};
  if(env.MT5_DATA)await env.MT5_DATA.put(cacheKey,JSON.stringify(value),{expirationTtl:60});
  return value;
 }catch(error){return {available:false,provider:"Trading Economics",events:[],message:String(error.message||error).slice(0,180)};}
}
function newsRisk(calendar,now=Date.now()){
 if(!calendar?.available)return {blocked:true,reason:"Iqtisodiy kalendar tasdiqlanmadi."};
 const critical=(calendar.events||[]).filter(e=>e.importance>=3&&(e.date_span==="1"?utcDate(new Date(e.timestamp))===utcDate(new Date(now)):Math.abs(e.timestamp-now)<=15*60*1000));
 return critical.length?{blocked:true,reason:"Yuqori ahamiyatli USD yangiligi: aniq vaqti noma’lum bo‘lsa butun UTC kuni, aks holda ±15 daqiqa bloklanadi.",events:critical.map(e=>({event:e.event,time:e.time,estimated_time:e.date_span==="1"}))}:{blocked:false,reason:"Hozir yuqori ahamiyatli USD yangilik blokirovkasi yo‘q."};
}
function aiConfig(env){
 const openRouterKey=env.OPENROUTER_API_KEY||env.OpenRouter_ap_key;
 const useNvidia=env.AI_PROVIDER==="nvidia"||(!openRouterKey&&Boolean(env.NVIDIA_API_KEY));
 if(useNvidia)return {provider:"NVIDIA NIM",key:env.NVIDIA_API_KEY,endpoint:"https://integrate.api.nvidia.com/v1/chat/completions",model:env.NVIDIA_MODEL||"meta/llama-3.3-70b-instruct"};
 return {provider:"OpenRouter",key:openRouterKey,endpoint:"https://openrouter.ai/api/v1/chat/completions",model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini"};
}
async function askAI(env,messages,options={}){
 const cfg=aiConfig(env);
 if(!cfg.key)throw new Error("AI API key is not configured");
 const headers={"Authorization":"Bearer "+cfg.key,"Content-Type":"application/json"};
 if(cfg.provider==="OpenRouter"){headers["HTTP-Referer"]=APP;headers["X-Title"]="AL GOLD AI";}
 const response=await fetch(cfg.endpoint,{method:"POST",headers,signal:AbortSignal.timeout(15000),
  body:JSON.stringify({model:options.model||cfg.model,messages,temperature:options.temperature??0.1,
   max_tokens:options.max_tokens??1200})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data?.error?.message||cfg.provider+" HTTP "+response.status);
 const content=data?.choices?.[0]?.message?.content;
 const answer=typeof content==="string"?content:Array.isArray(content)?content.map(x=>x.text||"").join("\n"):"";
 if(!answer.trim())throw new Error("AI returned an empty response");
 return {provider:cfg.provider,model:options.model||cfg.model,answer:answer.trim()};
}

function emaLast(values,period){
 if(values.length<period)return null;
 const k=2/(period+1);let v=values[0];
 for(let i=1;i<values.length;i++)v=values[i]*k+v*(1-k);
 return Number(v.toFixed(8));
}
function technicalContext(bars){
 const close=bars.map(b=>b.close),trs=[],atr=[];
 for(let i=0;i<bars.length;i++){
  const p=i?bars[i-1].close:bars[i].close;
  trs.push(Math.max(bars[i].high-bars[i].low,Math.abs(bars[i].high-p),Math.abs(bars[i].low-p)));
  atr.push(null);
 }
 if(bars.length>=14){
  let v=trs.slice(0,14).reduce((a,b)=>a+b,0)/14;atr[13]=v;
  for(let i=14;i<bars.length;i++){v=(v*13+trs[i])/14;atr[i]=v;}
 }
 let gain=0,loss=0,rsi=null;
 if(close.length>=15){
  for(let i=1;i<=14;i++){const d=close[i]-close[i-1];gain+=Math.max(0,d);loss+=Math.max(0,-d);}
  gain/=14;loss/=14;
  for(let i=15;i<close.length;i++){const d=close[i]-close[i-1];gain=(gain*13+Math.max(0,d))/14;loss=(loss*13+Math.max(0,-d))/14;}
  rsi=loss===0?100:Number((100-100/(1+gain/loss)).toFixed(2));
 }
 const fvg=[];
 for(let i=2;i<bars.length;i++){
  const left=bars[i-2],right=bars[i];
  if(left.high<right.low)fvg.push({type:"bullish",lower:left.high,upper:right.low,candle_index:i});
  else if(left.low>right.high)fvg.push({type:"bearish",lower:right.high,upper:left.low,candle_index:i});
 }
 const ob=[],start=Math.max(11,bars.length-80);
 for(let i=start+1;i<bars.length;i++){
  const a=atr[i]||0;if(a<=0)continue;
  const cur=bars[i],prior=bars.slice(i-10,i),body=cur.close-cur.open;
  const bull=body>=1.5*a&&cur.close>Math.max(...prior.map(x=>x.high));
  const bear=-body>=1.5*a&&cur.close<Math.min(...prior.map(x=>x.low));
  if(!bull&&!bear)continue;
  for(let j=i-1;j>=Math.max(start-1,i-6);j--){
   const c=bars[j],opposite=bull?c.close<c.open:c.close>c.open;
   if(opposite){ob.push({type:bull?"bullish":"bearish",lower:c.low,upper:c.high,candle_index:j,break_candle_index:i});break;}
  }
 }
 const lastAtr=atr[atr.length-1];
 return {indicators:{ema50:emaLast(close,50),ema200:emaLast(close,200),rsi14:rsi,atr14:lastAtr===null?null:Number(lastAtr.toFixed(8))},fair_value_gaps:fvg.slice(-5).reverse(),order_blocks:ob.slice(-5).reverse(),candle_count:bars.length};
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"";
 if(request.method==="OPTIONS"){if(!ALLOWED_ORIGINS.has(origin))return new Response(null,{status:403});return new Response(null,{status:204,headers:cors(origin)});}
 if(origin&&!ALLOWED_ORIGINS.has(origin))return json({ok:false,message:"Origin ruxsat etilmagan."},403,origin);
 if(url.pathname==="/health"&&request.method==="GET"){const ai=aiConfig(env);return json({ok:true,service:"AL GOLD AI · XM MT5 EA Bridge",broker:"XM MT5",bridge_mode:"EA push + on-demand candle requests",kv_configured:Boolean(env.MT5_DATA),bridge_token_configured:Boolean(env.MT5_BRIDGE_TOKEN),ai_provider:ai.provider,ai_configured:Boolean(ai.key),ai_model:ai.model,calendar_provider:"Trading Economics",calendar_configured:Boolean(env.TRADING_ECONOMICS_API_KEY),trading_enabled:false,note:"MT5 EA must be running in desktop MT5. This service analyzes data only; order execution is disabled."},200,origin);}
 if(url.pathname==="/api/economic-calendar"&&request.method==="GET"){
  if(!appAuth(request,env))return json({ok:false,message:"Ilova API tokeni noto‘g‘ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,available:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan; calendar request xavfsizlik uchun rad etildi."},503,origin);
  if(!await rateLimit(request,env,"calendar",20))return json({ok:false,message:"Calendar rate limit oshib ketdi."},429,origin);
  const calendar=await economicCalendar(env);
  return json({ok:calendar.available,...calendar,news_risk:newsRisk(calendar)},calendar.available?200:503,origin);
 }
 if(url.pathname==="/api/ai-status"&&request.method==="GET"){
  if(!appAuth(request,env))return json({ok:false,message:"Ilova API tokeni noto‘g‘ri yoki sozlanmagan."},401,origin);const ai=aiConfig(env);return json({configured:Boolean(ai.key),provider:ai.provider,model:ai.model,modules:MODULES.length,calendar_provider:"Trading Economics",calendar_configured:Boolean(env.TRADING_ECONOMICS_API_KEY),calendar_endpoint:"/api/economic-calendar",test_endpoint:"/api/ai-test"},200,origin);}
 if(url.pathname==="/api/ai-test"&&request.method==="POST"){
  if(!appAuth(request,env))return json({ok:false,message:"Ilova API tokeni noto‘g‘ri yoki sozlanmagan."},401,origin);
  if(!await rateLimit(request,env,"ai-test",6))return json({ok:false,message:"AI test rate limit yoki MT5_DATA KV sozlamasi mavjud emas."},429,origin);
  const cfg=aiConfig(env);if(!cfg.key)return json({ok:false,configured:false,message:"NVIDIA_API_KEY yoki OPENROUTER_API_KEY secret topilmadi."},503,origin);
  try{const result=await askAI(env,[{role:"system",content:"Reply exactly: AL GOLD AI AI connection OK."},{role:"user",content:"Connectivity test only; no trading advice."}],{max_tokens:32,temperature:0});
   return json({ok:true,configured:true,provider:result.provider,model:result.model,message:result.answer},200,origin);
  }catch(error){return json({ok:false,configured:true,message:String(error.message||error).slice(0,240)},502,origin);}
 }
 if(url.pathname==="/api/mt5-symbols-push"&&request.method==="POST"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  const body=await readBody(request);if(!body||!Array.isArray(body.symbols))return json({ok:false,message:"symbols array talab qilinadi."},400,origin);
  const symbols=body.symbols.filter(s=>s&&typeof s.symbol==="string").slice(0,3000);
  await env.MT5_DATA.put("mt5:symbols",JSON.stringify({ok:true,broker:"XM MT5",symbols,updated_at:new Date().toISOString()}));
  return json({ok:true,received:symbols.length},200,origin);
 }
 if(url.pathname==="/api/mt5-next-request"&&request.method==="GET"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"MT5_DATA KV binding sozlanmagan."},503,origin);
  const pending=await env.MT5_DATA.list({prefix:"mt5:pending:",limit:1});
  if(!pending.keys.length)return json({ok:true,request:null},200,origin);
  const key=pending.keys[0].name;
  const payload=await env.MT5_DATA.get(key);
  if(payload)await env.MT5_DATA.delete(key);
  return json({ok:true,request:payload?JSON.parse(payload):null},200,origin);
 }
 if(url.pathname==="/api/mt5-market-push"&&request.method==="POST"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"MT5_DATA KV binding sozlanmagan."},503,origin);
  const body=await readBody(request);
  if(!body||typeof body.id!=="string"||typeof body.symbol!=="string"||!Array.isArray(body.bars))return json({ok:false,message:"id, symbol va bars talab qilinadi."},400,origin);
  await env.MT5_DATA.put("mt5:market:"+body.id,JSON.stringify(body),{expirationTtl:90});
  return json({ok:true,received_bars:body.bars.length},200,origin);
 }
 if(url.pathname==="/api/mt5-symbols"&&request.method==="GET"){
  if(!appAuth(request,env))return json({ok:false,message:"Ilova API tokeni noto‘g‘ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,bridge_connected:false,symbols:[],message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  const raw=await env.MT5_DATA.get("mt5:symbols");
  if(!raw)return json({ok:false,bridge_connected:false,symbols:[],message:"MT5 EA hali instrumentlar ro'yxatini yubormadi."},503,origin);
  const data=JSON.parse(raw);return json({...data,bridge_connected:true},200,origin);
 }
 if(url.pathname==="/api/mt5-ai-analyze"&&request.method==="POST"){
  if(!appAuth(request,env))return json({ok:false,message:"Ilova API tokeni noto‘g‘ri yoki sozlanmagan."},401,origin);
  if(!await rateLimit(request,env,"analysis",6))return json({ok:false,message:"Tahlil so‘rovlari limiti yoki MT5_DATA KV sozlamasi mavjud emas."},429,origin);
  if(!aiConfig(env).key)return json({ok:false,message:"NVIDIA_API_KEY yoki OPENROUTER_API_KEY secret sozlanmagan."},503,origin);
  if(!env.MT5_DATA)return json({ok:false,bridge_connected:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  const body=await readBody(request);if(!body)return json({ok:false,message:"JSON so'rov noto'g'ri."},400,origin);
  const symbol=typeof body.symbol==="string"?body.symbol.trim():"";
  if(!/^[A-Za-z0-9._#-]{1,32}$/.test(symbol))return json({ok:false,message:"MT5 symbol noto'g'ri yoki tanlanmagan."},400,origin);
  const tf=timeframe(body.timeframe||"15m");if(!tf)return json({ok:false,message:"timeframe noto‘g‘ri. Mavjud qiymatlar: 1m, 5m, 15m, 30m, 1h, 4h, 1d."},400,origin);
  const requested=Array.isArray(body.active_modules)?body.active_modules.filter(x=>MODULES.includes(x)).slice(0,7):MODULES;
  const active=[...new Set([...requested,"Risk Guard AI"])];
  if(!active.length)return json({ok:false,message:"Kamida bitta AI modulni yoqing."},400,origin);
  const id=crypto.randomUUID();
  await env.MT5_DATA.put("mt5:pending:"+id,JSON.stringify({id,symbol,timeframe:tf}),{expirationTtl:45});
  let market=null;
  for(let i=0;i<12;i++){await sleep(1000);const raw=await env.MT5_DATA.get("mt5:market:"+id);if(raw){market=JSON.parse(raw);break;}}
  if(!market)return json({ok:false,bridge_connected:false,message:"MT5 EA javob bermadi. Desktop MT5 ochiq, Algo Trading yoqilgan va Worker URL ruxsat etilganini tekshiring."},504,origin);
  if(market.symbol!==symbol||market.timeframe!==tf||!Array.isArray(market.bars)||market.bars.length<200)return json({ok:false,message:"MT5 EA mos instrument/timeframe va 200–1500 ta yopilgan sham yuborishi kerak."},502,origin);
  const bars=market.bars.slice(-200).map(b=>({time:Number(b.time),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)}));
  if(bars.some((b,i)=>![b.time,b.open,b.high,b.low,b.close].every(Number.isFinite)||b.time<=0||b.open<=0||b.high<=0||b.low<=0||b.close<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||(i>0&&b.time<=bars[i-1].time)))return json({ok:false,message:"MT5 shamlarida narx, vaqt, tartib yoki OHLC qiymati noto‘g‘ri."},502,origin);
  const last=bars[bars.length-1],prev=bars[bars.length-2],technical=technicalContext(bars);
  const calendar=await economicCalendar(env),newsRiskState=newsRisk(calendar);
  const snapshot={symbol,description:market.description||"",broker:"XM MT5",timeframe:tf,source:"XM MT5 desktop terminal via EA",latest_price:last.close,latest_candle_change_percent:prev.close?Number(((last.close-prev.close)/prev.close*100).toFixed(4)):0,market_context:technical,economic_calendar:calendar,news_risk:newsRiskState,bars,requested_modules:active};
  try{
   const ai=await askAI(env,[{role:"system",content:"You are a cautious market analyst for the exact MT5 instrument and timeframe supplied. It may be any instrument in the terminal; never assume gold from its symbol alone. Use supplied indicators and price-action structures as facts. Never invent prices, indicators, fundamentals or news. Use the supplied economic_calendar only when available=true. If unavailable, News AI must explicitly report unavailable and must not guess. Treat news_risk.blocked=true as a hard veto: Risk Guard risk_ok must be false. High-importance USD events within the supplied safety window block confirmation. Return valid JSON only: {results:[{module,bias,confidence,analysis,invalidation,risk_note,risk_ok,news_available}]}. bias is bullish/bearish/neutral; confidence is 0-100. Each module must independently analyze its role. For Risk Guard AI, risk_ok must be true only when all supplied safety facts are known and no material red flag exists; if spread/session/news risk is unknown, set false. For other modules risk_ok may be null. Weak evidence means neutral and low confidence. This is analysis only; never claim to place orders."},{role:"user",content:"Analyze each requested module independently. Return valid JSON only. "+JSON.stringify(snapshot)}],{max_tokens:1800});
   let parsed;try{const raw=ai.answer.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"");parsed=JSON.parse(raw);}catch{return json({ok:false,message:"AI javobi JSON emas."},502,origin);}
   const resultByModule=new Map();
   if(Array.isArray(parsed.results)){
    for(const item of parsed.results){
     if(!item||typeof item!=="object"||typeof item.module!=="string"||!active.includes(item.module)||resultByModule.has(item.module))continue;
     const confidence=Number(item.confidence);
     resultByModule.set(item.module,{...item,confidence:Number.isFinite(confidence)?Math.max(0,Math.min(100,confidence)):0,bias:["bullish","bearish","neutral"].includes(String(item.bias).toLowerCase())?String(item.bias).toLowerCase():"neutral"});
    }
   }
   const results=[...resultByModule.values()];
   const risk=results.find(x=>x.module==="Risk Guard AI");
   const news=results.find(x=>x.module==="News AI");
   if(risk&&newsRiskState.blocked){risk.risk_ok=false;risk.risk_note=newsRiskState.reason;}
   const directionalModules=["Trend AI","Scalping AI","Technical AI","Price Action AI","Volatility AI"];
   const directional=results.filter(x=>directionalModules.includes(x.module));
   const allDirectionalPresent=directionalModules.every(name=>directional.some(x=>x.module===name));
   const qualified=directional.filter(x=>x.confidence>=60&&x.bias!=="neutral");
   const bullish=qualified.filter(x=>x.bias==="bullish").length;
   const bearish=qualified.filter(x=>x.bias==="bearish").length;
   let consensus={direction:"WAIT",confirmed:false,reason:"Yetarli mustaqil tasdiq yoki xavfsizlik ruxsati yo‘q."};
   if(!risk||risk.risk_ok!==true)consensus.reason="Risk Guard xavfsizlikni tasdiqlamadi; savdo signali bloklandi.";
   else if(newsRiskState.blocked)consensus.reason=newsRiskState.reason;
   else if(!calendar.available||!news||news.available===false||news.news_available!==true)consensus.reason="Jonli iqtisodiy kalendar tasdiqlanmagan; yangilik xavfi noma’lum.";
   else if(!allDirectionalPresent)consensus.reason="5 ta mustaqil yo‘nalish modulining barchasi javob bermadi.";
   else if(bullish>=4)consensus={direction:"BUY_BIAS",confirmed:true,reason:"5 ta noyob yo‘nalish modulidan kamida 4 tasi bullish va Risk Guard tasdiqladi."};
   else if(bearish>=4)consensus={direction:"SELL_BIAS",confirmed:true,reason:"5 ta noyob yo‘nalish modulidan kamida 4 tasi bearish va Risk Guard tasdiqladi."};
   else consensus.reason="5 yo‘nalish modulidan 4 tasi bir tomonga kelishmadi.";
   return json({ok:results.length>0,symbol,description:snapshot.description,broker:"XM MT5",timeframe:tf,source:snapshot.source,latest_price:last.close,market_context:technical,ai_provider:ai.provider,ai_model:ai.model,available_modules:results.length,requested_modules:active.length,results,consensus,economic_calendar:{available:calendar.available,provider:calendar.provider,updated_at:calendar.updated_at,event_count:calendar.events?.length||0},news_risk:newsRiskState,trading_enabled:false,note:"Tahlil yakunlandi. Brokerga order yuborilmaydi."},200,origin);
  }catch(error){return json({ok:false,message:String(error.message||error).slice(0,240)},502,origin);}
 }
 if(url.pathname==="/api/gold-ai-analyze"||url.pathname==="/api/market"||url.pathname==="/api/ai-analyze")return json({ok:false,message:"Universal XM MT5 uchun /api/mt5-symbols va /api/mt5-ai-analyze endpointlaridan foydalaning.",trading_enabled:false},410,origin);
 return json({ok:false,message:"Not found"},404,origin);
}};