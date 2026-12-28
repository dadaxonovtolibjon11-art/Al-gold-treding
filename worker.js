const ALLOWED_ORIGINS = new Set(["https://dadaxonovtolibjon11-art.github.io","http://localhost:8788","http://127.0.0.1:8788"]);
const MODULES=["Trend AI","Scalping AI","News AI","Technical AI","Price Action AI","Volatility AI","Risk Guard AI"];
const TIMEFRAMES=["1m","5m","15m","30m","1h","4h","1d"];
const APP="https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/";
function cors(origin){const headers={"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};if(ALLOWED_ORIGINS.has(origin))headers["Access-Control-Allow-Origin"]=origin;return headers;}
function json(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",...cors(origin)}});}
function auth(req,env){return Boolean(env.MT5_BRIDGE_TOKEN)&&req.headers.get("Authorization")==="Bearer "+env.MT5_BRIDGE_TOKEN;}
async function readBody(req){try{const size=Number(req.headers.get("Content-Length")||0);if(size>1048576)return null;const raw=await req.text();if(raw.length>1048576)return null;return JSON.parse(raw);}catch{return null;}}
async function rateLimited(request,env,scope,limit){
 if(!env.MT5_DATA)return true;
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));
 const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("").slice(0,24);
 const key="rate:"+scope+":"+Math.floor(Date.now()/60000)+":"+hash;
 const count=Number(await env.MT5_DATA.get(key)||0);
 if(count>=limit)return true;
 await env.MT5_DATA.put(key,String(count+1),{expirationTtl:90});
 return false;
}
function timeframe(s){return TIMEFRAMES.includes(s)?s:null;}
function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"";
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
 if(url.pathname==="/"&&request.method==="GET")return Response.redirect(APP,302);
 if(url.pathname==="/health"&&request.method==="GET"){
  let mt5BridgeConnected=false,mt5SymbolsUpdatedAt=null;
  if(env.MT5_DATA){
   try{
    const raw=await env.MT5_DATA.get("mt5:symbols");
    if(raw){
     const saved=JSON.parse(raw);
     mt5SymbolsUpdatedAt=saved.updated_at||null;
     const age=mt5SymbolsUpdatedAt?Date.now()-Date.parse(mt5SymbolsUpdatedAt):Infinity;
     mt5BridgeConnected=Number.isFinite(age)&&age>=-30000&&age<=180000&&Array.isArray(saved.symbols)&&saved.symbols.length>0;
    }
   }catch{}
  }
  return json({ok:true,service:"AL GOLD AI · XM MT5 EA Bridge",broker:"XM MT5",bridge_mode:"EA push + on-demand candle requests",kv_configured:Boolean(env.MT5_DATA),bridge_token_configured:Boolean(env.MT5_BRIDGE_TOKEN),ai_configured:Boolean(env.OPENROUTER_API_KEY),mt5_bridge_connected:mt5BridgeConnected,mt5_symbols_updated_at:mt5SymbolsUpdatedAt,trading_enabled:false,note:"MT5 EA must be running in desktop MT5. This service analyzes data only; order execution is disabled."},200,origin);
 }
 if(url.pathname==="/api/ai-status"&&request.method==="GET")return json({configured:Boolean(env.OPENROUTER_API_KEY),model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",modules:MODULES.length,test_endpoint:"/api/ai-test"},200,origin);
 if(url.pathname==="/api/ai-test"&&request.method==="POST"){
  if(!env.MT5_DATA)return json({ok:false,configured:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan; xavfsiz rate-limit uchun KV talab qilinadi."},503,origin);
  if(await rateLimited(request,env,"ai-test",2))return json({ok:false,message:"AI test limiti tugadi. Keyinroq qayta urinib ko‘ring."},429,origin);
  if(!env.OPENROUTER_API_KEY)return json({ok:false,configured:false,message:"OPENROUTER_API_KEY secret topilmadi."},503,origin);
  try{const r=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":APP,"X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"Reply exactly: AL GOLD AI OpenRouter connection OK."},{role:"user",content:"Connectivity test only; no trading advice."}],max_tokens:24,temperature:0})});
   const p=await r.json().catch(()=>({}));if(!r.ok)return json({ok:false,configured:true,message:p?.error?.message||"OpenRouter HTTP "+r.status},502,origin);
   const answer=p?.choices?.[0]?.message?.content||"";return json({ok:Boolean(answer),configured:true,model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",message:answer||"AI javobi bo'sh."},200,origin);
  }catch{return json({ok:false,configured:true,message:"OpenRouter bilan aloqa xatosi."},502,origin);}
 }
 if(url.pathname==="/api/mt5-symbols-push"&&request.method==="POST"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  const body=await readBody(request);if(!body||!Array.isArray(body.symbols))return json({ok:false,message:"symbols array talab qilinadi."},400,origin);
  const symbols=body.symbols.filter(s=>s&&typeof s.symbol==="string"&&/^[A-Za-z0-9._#-]{1,32}$/.test(s.symbol)&&(!s.description||typeof s.description==="string")&&(!s.path||typeof s.path==="string")).slice(0,1500);
  await env.MT5_DATA.put("mt5:symbols",JSON.stringify({ok:true,broker:"XM MT5",symbols,updated_at:new Date().toISOString()}));
  return json({ok:true,received:symbols.length},200,origin);
 }
 if(url.pathname==="/api/mt5-next-request"&&request.method==="GET"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"MT5_DATA KV binding sozlanmagan."},503,origin);
  const pending=await env.MT5_DATA.get("mt5:pending");
  if(!pending)return json({ok:true,request:null},200,origin);
  await env.MT5_DATA.delete("mt5:pending");
  return json({ok:true,request:JSON.parse(pending)},200,origin);
 }
 if(url.pathname==="/api/mt5-market-push"&&request.method==="POST"){
  if(!auth(request,env))return json({ok:false,message:"Bridge token noto'g'ri yoki sozlanmagan."},401,origin);
  if(!env.MT5_DATA)return json({ok:false,message:"MT5_DATA KV binding sozlanmagan."},503,origin);
  const body=await readBody(request);
  if(!body||typeof body.id!=="string"||!/^[0-9a-f-]{36}$/i.test(body.id)||typeof body.symbol!=="string"||!/^[A-Za-z0-9._#-]{1,32}$/.test(body.symbol)||!timeframe(body.timeframe)||!Array.isArray(body.bars)||body.bars.length>250)return json({ok:false,message:"id, symbol, timeframe va 1–250 bars talab qilinadi."},400,origin);
  await env.MT5_DATA.put("mt5:market:"+body.id,JSON.stringify(body),{expirationTtl:90});
  return json({ok:true,received_bars:body.bars.length},200,origin);
 }
 if(url.pathname==="/api/mt5-symbols"&&request.method==="GET"){
  if(!env.MT5_DATA)return json({ok:false,bridge_connected:false,symbols:[],message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  const raw=await env.MT5_DATA.get("mt5:symbols");
  if(!raw)return json({ok:false,bridge_connected:false,symbols:[],message:"MT5 EA hali instrumentlar ro'yxatini yubormadi."},503,origin);
  const data=JSON.parse(raw);return json({...data,bridge_connected:true},200,origin);
 }
 if(url.pathname==="/api/mt5-ai-analyze"&&request.method==="POST"){
  if(!env.OPENROUTER_API_KEY)return json({ok:false,message:"OPENROUTER_API_KEY secret sozlanmagan."},503,origin);
  if(!env.MT5_DATA)return json({ok:false,bridge_connected:false,message:"Cloudflare KV binding MT5_DATA sozlanmagan."},503,origin);
  if(await rateLimited(request,env,"mt5-ai",4))return json({ok:false,message:"Tahlil limiti tugadi yoki KV sozlanmagan. Bir daqiqadan keyin qayta urinib ko‘ring."},429,origin);
  const body=await readBody(request);if(!body)return json({ok:false,message:"JSON so'rov noto'g'ri."},400,origin);
  const symbol=typeof body.symbol==="string"?body.symbol.trim():"";
  if(!/^[A-Za-z0-9._#-]{1,32}$/.test(symbol))return json({ok:false,message:"MT5 symbol noto'g'ri yoki tanlanmagan."},400,origin);
  const tf=timeframe(body.timeframe||"15m");if(!tf)return json({ok:false,message:"Timeframe noto‘g‘ri."},400,origin);
  const active=Array.isArray(body.active_modules)?body.active_modules.filter(x=>MODULES.includes(x)).slice(0,7):MODULES;
  if(!active.length)return json({ok:false,message:"Kamida bitta AI modulni yoqing."},400,origin);
  const existing=await env.MT5_DATA.get("mt5:pending");
  if(existing)return json({ok:false,busy:true,message:"MT5 bridge boshqa tahlil so‘rovini bajaryapti. Biroz kutib qayta urinib ko‘ring."},429,origin);
  const id=crypto.randomUUID();
  await env.MT5_DATA.put("mt5:pending",JSON.stringify({id,symbol,timeframe:tf}),{expirationTtl:45});
  let market=null;
  for(let i=0;i<18;i++){await sleep(1000);const raw=await env.MT5_DATA.get("mt5:market:"+id);if(raw){market=JSON.parse(raw);break;}}
  if(!market)return json({ok:false,bridge_connected:false,message:"MT5 EA javob bermadi. Desktop MT5 ochiq, Algo Trading yoqilgan va Worker URL ruxsat etilganini tekshiring."},504,origin);
  if(market.symbol!==symbol||market.timeframe!==tf||!Array.isArray(market.bars)||market.bars.length<50)return json({ok:false,message:"MT5 EA noto'g'ri yoki 50 tadan kam sham yubordi."},502,origin);
  const bars=market.bars.slice(-200).map(b=>({time:Number(b.time),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)}));
  if(bars.some((b,i)=>![b.time,b.open,b.high,b.low,b.close].every(Number.isFinite)||b.time<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)||(i>0&&b.time<=bars[i-1].time)))return json({ok:false,message:"MT5 sham ma’lumotlari noto‘g‘ri yoki vaqt tartibi buzilgan."},502,origin);
  const last=bars[bars.length-1],prev=bars[bars.length-2];
  const snapshot={symbol,description:market.description||"",broker:"XM MT5",timeframe:tf,source:"XM MT5 desktop terminal via EA",latest_price:last.close,latest_candle_change_percent:prev.close?Number(((last.close-prev.close)/prev.close*100).toFixed(4)):0,bars:bars.slice(-100),requested_modules:active};
  try{
   const ai=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":APP,"X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"You are a cautious market analyst for an XM MT5 account. Analyze only the exact instrument and timeframe in the supplied MT5 snapshot. It may be forex, metals, energies, commodities, indices, shares, ETFs or crypto CFDs if present in that actual terminal. Never infer instrument type solely from its symbol; use description. Do not invent prices, indicators, fundamentals or news. No live news feed is supplied; say so. Return JSON with results array; each item has module, bias (bullish/bearish/neutral), confidence (0-100), analysis, invalidation, risk_note. If evidence is weak use neutral and low confidence. Analysis only: never claim to place orders."},{role:"user",content:"Analyze each requested module independently. JSON only. "+JSON.stringify(snapshot)}],response_format:{type:"json_object"},max_tokens:1800,temperature:0.1})});
   const ap=await ai.json().catch(()=>({}));if(!ai.ok)return json({ok:false,message:ap?.error?.message||"OpenRouter tahlilni bajarmadi."},502,origin);
   let parsed;try{parsed=JSON.parse(ap?.choices?.[0]?.message?.content||"{}");}catch{return json({ok:false,message:"AI javobi JSON emas."},502,origin);}
   const results=Array.isArray(parsed.results)?parsed.results.filter(x=>x&&active.includes(x.module)).map(x=>({module:x.module,bias:["bullish","bearish","neutral"].includes(String(x.bias).toLowerCase())?String(x.bias).toLowerCase():"neutral",confidence:Number.isFinite(Number(x.confidence))?Math.max(0,Math.min(100,Math.round(Number(x.confidence)))):0,analysis:typeof x.analysis==="string"?x.analysis.slice(0,1200):"Yetarli tahlil izohi qaytmadi.",invalidation:typeof x.invalidation==="string"?x.invalidation.slice(0,500):"Ko‘rsatilmagan",risk_note:typeof x.risk_note==="string"?x.risk_note.slice(0,500):"Mustaqil risk tekshiruvi talab qilinadi."})):[];
   return json({ok:results.length>0,symbol,description:snapshot.description,broker:"XM MT5",timeframe:tf,source:snapshot.source,latest_price:last.close,available_modules:results.length,requested_modules:active.length,results,trading_enabled:false,note:"Tahlil yakunlandi. Brokerga order yuborilmaydi."},200,origin);
  }catch{return json({ok:false,message:"OpenRouter AI xizmatiga ulanishda xato."},502,origin);}
 }
 if(url.pathname==="/api/gold-ai-analyze"||url.pathname==="/api/market"||url.pathname==="/api/ai-analyze")return json({ok:false,message:"Universal XM MT5 uchun /api/mt5-symbols va /api/mt5-ai-analyze endpointlaridan foydalaning.",trading_enabled:false},410,origin);
 return json({ok:false,message:"Not found"},404,origin);
}};