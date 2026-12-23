const ALLOWED_ORIGINS = new Set(["https://dadaxonovtolibjon11-art.github.io","http://localhost:8788","http://127.0.0.1:8788"]);
function corsHeaders(origin){return {"Access-Control-Allow-Origin":ALLOWED_ORIGINS.has(origin)?origin:"https://dadaxonovtolibjon11-art.github.io","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};}
function json(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...corsHeaders(origin)}});}
const MODULES=["Trend AI","Scalping AI","News AI","Technical AI","Price Action AI","Volatility AI","Risk Guard AI"];
const TIMEFRAMES=["1m","5m","15m","30m","1h","4h","1d"];
function bridgeHeaders(env){const h={"Accept":"application/json"};if(env.MT5_BRIDGE_TOKEN)h.Authorization="Bearer "+env.MT5_BRIDGE_TOKEN;return h;}
function bridgeUrl(env,path,params={}){const u=new URL(path,env.MT5_BRIDGE_URL.endsWith("/")?env.MT5_BRIDGE_URL:env.MT5_BRIDGE_URL+"/");for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));return u;}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"";
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders(origin)});
 if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"AL GOLD AI · Universal XM MT5",broker:"XM",instrument_universe:"Symbols supplied by the connected MT5 terminal",bridge_connected:Boolean(env.MT5_BRIDGE_URL),ai_configured:Boolean(env.OPENROUTER_API_KEY),trading_enabled:false,note:"Market data and symbol list require a separately deployed MT5 bridge. Order execution is disabled."},200,origin);
 if(url.pathname==="/api/ai-status"&&request.method==="GET")return json({configured:Boolean(env.OPENROUTER_API_KEY),model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",modules:MODULES.length,test_endpoint:"/api/ai-test",instrument_universe:"XM MT5 bridge"},200,origin);
 if(url.pathname==="/api/ai-test"&&request.method==="POST"){
  if(!env.OPENROUTER_API_KEY)return json({ok:false,configured:false,message:"OPENROUTER_API_KEY secret topilmadi."},503,origin);
  try{const r=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":"https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/","X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"Reply exactly: AL GOLD AI OpenRouter connection OK."},{role:"user",content:"Connectivity test only; no trading advice."}],max_tokens:24,temperature:0})});
   const p=await r.json().catch(()=>({}));if(!r.ok)return json({ok:false,configured:true,message:p?.error?.message||"OpenRouter HTTP "+r.status},502,origin);
   const answer=p?.choices?.[0]?.message?.content||"";return json({ok:Boolean(answer),configured:true,model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",message:answer||"AI javobi bo'sh."},200,origin);
  }catch{return json({ok:false,configured:true,message:"OpenRouter bilan aloqa xatosi."},502,origin);}
 }
 if(url.pathname==="/api/mt5-symbols"&&request.method==="GET"){
  if(!env.MT5_BRIDGE_URL)return json({ok:false,bridge_connected:false,symbols:[],message:"MT5 bridge ulanmagan. Worker sozlamasida MT5_BRIDGE_URL kerak."},503,origin);
  try{const r=await fetch(bridgeUrl(env,"symbols"),{headers:bridgeHeaders(env)});const data=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(data.symbols))return json({ok:false,bridge_connected:false,symbols:[],message:data.message||"Bridge symbols ro'yxatini qaytarmadi."},502,origin);
   const symbols=data.symbols.filter(s=>s&&typeof s.symbol==="string").map(s=>({symbol:s.symbol,description:String(s.description||""),path:String(s.path||""),bid:Number.isFinite(Number(s.bid))?Number(s.bid):null,ask:Number.isFinite(Number(s.ask))?Number(s.ask):null,trade_mode:s.trade_mode??null,volume_min:s.volume_min??null,volume_step:s.volume_step??null,volume_max:s.volume_max??null}));
   return json({ok:true,bridge_connected:true,broker:data.broker||"XM MT5",symbols,updated_at:data.updated_at||null},200,origin);
  }catch{return json({ok:false,bridge_connected:false,symbols:[],message:"MT5 bridge serveriga ulanish xatosi."},502,origin);}
 }
 if(url.pathname==="/api/mt5-ai-analyze"&&request.method==="POST"){
  if(!env.OPENROUTER_API_KEY)return json({ok:false,message:"OPENROUTER_API_KEY secret sozlanmagan."},503,origin);
  if(!env.MT5_BRIDGE_URL)return json({ok:false,bridge_connected:false,message:"MT5 bridge hali ulanmagan. MT5_BRIDGE_URL sozlanishi kerak."},503,origin);
  let body={};try{body=await request.json();}catch{return json({ok:false,message:"JSON so'rov noto'g'ri."},400,origin);}
  const symbol=typeof body.symbol==="string"?body.symbol.trim():"";
  if(!/^[A-Za-z0-9._#-]{1,32}$/.test(symbol))return json({ok:false,message:"MT5 symbol noto'g'ri yoki tanlanmagan."},400,origin);
  const timeframe=TIMEFRAMES.includes(body.timeframe)?body.timeframe:"15m";
  const active=Array.isArray(body.active_modules)?body.active_modules.filter(x=>MODULES.includes(x)).slice(0,7):MODULES;
  if(!active.length)return json({ok:false,message:"Kamida bitta AI modulni yoqing."},400,origin);
  try{
   const r=await fetch(bridgeUrl(env,"market",{symbol,timeframe}),{headers:bridgeHeaders(env)});
   const market=await r.json().catch(()=>({}));
   if(!r.ok||market.symbol!==symbol||!Array.isArray(market.bars)||market.bars.length<50)return json({ok:false,bridge_connected:false,message:market.message||"Tanlangan MT5 instrument uchun kamida 50 ta sham olinmadi yoki symbol mos kelmadi."},502,origin);
   const bars=market.bars.slice(-200).map(b=>({time:Number(b.time),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)}));
   if(bars.some(b=>![b.time,b.open,b.high,b.low,b.close].every(Number.isFinite)))return json({ok:false,message:"MT5 bridge sham formati noto'g'ri."},502,origin);
   const last=bars[bars.length-1],prev=bars[bars.length-2];
   const snapshot={symbol,description:String(market.description||""),broker:market.broker||"XM MT5",timeframe,source:market.source||"MT5 EA bridge",latest_price:last.close,latest_candle_change_percent:prev.close?Number(((last.close-prev.close)/prev.close*100).toFixed(4)):0,bars:bars.slice(-100),requested_modules:active,news:Array.isArray(market.news)?market.news.slice(0,12):null,contract:market.contract||null,spread:market.spread??null};
   const ai=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":"https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/","X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"You are a cautious multi-instrument market analyst for an XM MT5 account. Analyze only the exact instrument and timeframe in the supplied MT5 snapshot. It may be forex, metals, energies, commodities, indices, shares, ETFs or crypto CFDs if present in that actual terminal. Never assume a symbol category from its name; use supplied description/contract metadata. Do not invent prices, indicators, fundamentals or news. If live news is absent, say no live news feed was supplied. Return JSON with results array; each item has module, bias (bullish/bearish/neutral), confidence (0-100), analysis, invalidation, risk_note. If evidence is weak or data insufficient use neutral and low confidence. This is analysis only; never claim to place orders."},{role:"user",content:"Analyze each requested module independently for the selected XM MT5 instrument. Return JSON only. "+JSON.stringify(snapshot)}],response_format:{type:"json_object"},max_tokens:1800,temperature:0.1})});
   const ap=await ai.json().catch(()=>({}));if(!ai.ok)return json({ok:false,message:ap?.error?.message||"OpenRouter tahlilni bajarmadi."},502,origin);
   let parsed;try{parsed=JSON.parse(ap?.choices?.[0]?.message?.content||"{}");}catch{return json({ok:false,message:"AI javobi JSON emas."},502,origin);}
   const results=Array.isArray(parsed.results)?parsed.results.filter(x=>active.includes(x.module)):[];
   return json({ok:results.length>0,symbol,description:snapshot.description,broker:snapshot.broker,timeframe,source:snapshot.source,latest_price:last.close,available_modules:results.length,requested_modules:active.length,results,trading_enabled:false,note:"Tanlangan MT5 instrument tahlil qilindi. Brokerga order yuborilmaydi."},200,origin);
  }catch{return json({ok:false,message:"MT5 bridge yoki AI xizmatiga ulanishda xato."},502,origin);}
 }
 if(url.pathname==="/api/gold-ai-analyze"||url.pathname==="/api/market"||url.pathname==="/api/ai-analyze")return json({ok:false,message:"Universal MT5 uchun /api/mt5-symbols va /api/mt5-ai-analyze endpointlaridan foydalaning.",trading_enabled:false},410,origin);
 return json({ok:false,message:"Not found"},404,origin);
}};