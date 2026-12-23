const ALLOWED_ORIGINS = new Set(["https://dadaxonovtolibjon11-art.github.io","http://localhost:8788","http://127.0.0.1:8788"]);
function corsHeaders(origin){return {"Access-Control-Allow-Origin":ALLOWED_ORIGINS.has(origin)?origin:"https://dadaxonovtolibjon11-art.github.io","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};}
function json(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...corsHeaders(origin)}});}
const MODULES=["Trend AI","Scalping AI","News AI","Technical AI","Price Action AI","Volatility AI","Risk Guard AI"];
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin")||"";
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:corsHeaders(origin)});
 if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"AL GOLD AI · XM MT5",instrument:"XAUUSD",broker:"XM",bridge_connected:Boolean(env.GOLD_MARKET_DATA_URL),ai_configured:Boolean(env.OPENROUTER_API_KEY),trading_enabled:false,note:"MT5 EA bridge ma'lumot manbasi ulanmaguncha order ijrosi o'chiq."},200,origin);
 if(url.pathname==="/api/ai-status"&&request.method==="GET")return json({configured:Boolean(env.OPENROUTER_API_KEY),model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",modules:7,test_endpoint:"/api/ai-test",instrument:"XAUUSD"},200,origin);
 if(url.pathname==="/api/ai-test"&&request.method==="POST"){
  if(!env.OPENROUTER_API_KEY)return json({ok:false,configured:false,message:"OPENROUTER_API_KEY secret topilmadi."},503,origin);
  try{const r=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":"https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/","X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"Reply exactly: AL GOLD AI OpenRouter connection OK."},{role:"user",content:"Connectivity test only; no trading advice."}],max_tokens:24,temperature:0})});
   const p=await r.json().catch(()=>({}));if(!r.ok)return json({ok:false,configured:true,message:p?.error?.message||"OpenRouter HTTP "+r.status},502,origin);
   const answer=p?.choices?.[0]?.message?.content||"";return json({ok:Boolean(answer),configured:true,model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",message:answer||"AI javobi bo'sh."},200,origin);
  }catch{return json({ok:false,configured:true,message:"OpenRouter bilan aloqa xatosi."},502,origin);}
 }
 if(url.pathname==="/api/gold-ai-analyze"&&request.method==="POST"){
  if(!env.OPENROUTER_API_KEY)return json({ok:false,message:"OPENROUTER_API_KEY secret sozlanmagan."},503,origin);
  if(!env.GOLD_MARKET_DATA_URL)return json({ok:false,bridge_connected:false,message:"XM MT5 EA bridge hali ulanmagan. GOLD_MARKET_DATA_URL sozlanishi kerak."},503,origin);
  let body={};try{body=await request.json();}catch{return json({ok:false,message:"JSON so'rov noto'g'ri."},400,origin);}
  const interval=["1m","5m","15m","30m","1h","4h","1d"].includes(body.interval)?body.interval:"15m";
  const active=Array.isArray(body.active_modules)?body.active_modules.filter(x=>MODULES.includes(x)).slice(0,7):MODULES;
  if(!active.length)return json({ok:false,message:"Kamida bitta AI modulni yoqing."},400,origin);
  try{
   const headers={"Accept":"application/json"};if(env.GOLD_MARKET_DATA_TOKEN)headers.Authorization="Bearer "+env.GOLD_MARKET_DATA_TOKEN;
   const feed=await fetch(env.GOLD_MARKET_DATA_URL,{headers});const market=await feed.json().catch(()=>({}));
   if(!feed.ok||!Array.isArray(market.bars)||market.bars.length<50)return json({ok:false,bridge_connected:false,message:"MT5 bridge dan kamida 50 ta GOLD sham olinmadi."},502,origin);
   const bars=market.bars.slice(-200).map(b=>({time:Number(b.time),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)}));
   if(bars.some(b=>![b.time,b.open,b.high,b.low,b.close].every(Number.isFinite)))return json({ok:false,message:"MT5 bridge sham formati noto'g'ri."},502,origin);
   const last=bars[bars.length-1],prev=bars[bars.length-2];
   const snapshot={symbol:"XAUUSD",broker:"XM MT5",timeframe:interval,source:market.source||"XM MT5 EA bridge",latest_price:last.close,latest_candle_change_percent:prev.close?Number(((last.close-prev.close)/prev.close*100).toFixed(3)):0,bars:bars.slice(-100),requested_modules:active,news:market.news||null};
   const ai=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":"https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/","X-Title":"AL GOLD AI"},body:JSON.stringify({model:env.OPENROUTER_MODEL||"openai/gpt-4o-mini",messages:[{role:"system",content:"You analyze only XAUUSD gold using the supplied XM MT5 data. Never analyze crypto, BTC, or other instruments. Do not invent prices, indicators, or news. If live news is absent, clearly say no live news feed was supplied. Return JSON with results array; each item has module, bias (bullish/bearish/neutral), confidence (0-100), analysis, invalidation, risk_note. If evidence is weak use neutral. This is analysis only; never claim to place orders."},{role:"user",content:"Analyze each requested module independently. JSON only. "+JSON.stringify(snapshot)}],response_format:{type:"json_object"},max_tokens:1600,temperature:0.1})});
   const ap=await ai.json().catch(()=>({}));if(!ai.ok)return json({ok:false,message:ap?.error?.message||"OpenRouter tahlilni bajarmadi."},502,origin);
   let parsed;try{parsed=JSON.parse(ap?.choices?.[0]?.message?.content||"{}");}catch{return json({ok:false,message:"AI javobi JSON emas."},502,origin);}
   const results=Array.isArray(parsed.results)?parsed.results.filter(x=>active.includes(x.module)):[];
   return json({ok:results.length>0,symbol:"XAUUSD",broker:"XM MT5",interval,source:snapshot.source,latest_price:last.close,available_modules:results.length,requested_modules:active.length,results,trading_enabled:false,note:"Faqat GOLD tahlili. Brokerga order yuborilmaydi."},200,origin);
  }catch{return json({ok:false,message:"MT5 bridge yoki AI xizmatiga ulanishda xato."},502,origin);}
 }
 if(url.pathname==="/api/market"||url.pathname==="/api/ai-analyze")return json({ok:false,bridge_connected:false,trading_enabled:false,message:"Faqat XAUUSD GOLD uchun /api/gold-ai-analyze endpointidan foydalaning."},410,origin);
 return json({ok:false,message:"Not found"},404,origin);
}};
