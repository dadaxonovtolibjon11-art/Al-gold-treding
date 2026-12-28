# AL GOLD AI — XM MT5 Bridge (Uzbek)

`AL_GOLD_AI_Bridge.mq5` **faqat o‘qish va tahlil** uchun. Order ijrosi alohida `AL_GOLD_DEMO_Executor.mq5` faylida va DEMO hisobga qattiq cheklangan.

## Arxitektura

1. Cloudflare Worker ilovaning API'si bo'ladi.
2. Cloudflare Workers KV binding nomi `MT5_DATA` bo'ladi.
3. Maxfiy `MT5_BRIDGE_TOKEN` Worker secret va MT5 EA inputida bir xil bo'ladi.
4. MT5 desktop terminalidagi EA broker terminalida mavjud instrumentlar ro'yxatini yuboradi.
5. Ilova tahlil so'raganda Worker MT5 EA'ga symbol/timeframe so'rovini navbatga qo'yadi; EA shamlarni olib Worker'ga qaytaradi.
6. Worker NVIDIA NIM yoki OpenRouter orqali tahlil qiladi.

## 1. Cloudflare sozlamalari

1. Cloudflare Dashboard → Workers & Pages → AL GOLD AI Worker → **Settings**.
2. **Bindings** → Add → **KV namespace**.
3. Variable name: `MT5_DATA`; yangi KV namespace yarating yoki tanlang.
4. **Variables and Secrets** bo'limida `MT5_BRIDGE_TOKEN` nomli **Secret** yarating. Kuchli tasodifiy token ishlating. Uni chatga yoki GitHub'ga joylamang.
5. NVIDIA ishlatish uchun `NVIDIA_API_KEY` secret yarating va `AI_PROVIDER=nvidia` variable qo‘ying. Model: `meta/llama-3.3-70b-instruct`. Muqobil: `OPENROUTER_API_KEY`. Kalit qiymatini hech kimga yubormang.
6. Worker'ni qayta deploy qiling.
7. Worker URL manzilini brauzerda `/health` bilan tekshiring. Javobda `kv_configured:true`, `bridge_token_configured:true` ko'rinishi kerak.

> KV binding bo'lmasa, instrumentlar ro'yxati va tahlil endpointlari ishlamaydi.

## 2. MT5 desktop terminal

1. `AL_GOLD_AI_Bridge.mq5` faylini MetaTrader 5 → File → Open Data Folder → `MQL5/Experts` ichiga ko'chiring.
2. MetaEditor'da faylni ochib Compile bosing. `.ex5` hosil bo'lishi kerak.
3. MT5 → Tools → Options → Expert Advisors bo'limida **Allow WebRequest for listed URL** ni yoqing.
4. Worker'ning HTTPS origin manzilini whitelist'ga qo'shing. Masalan: `https://your-worker.workers.dev` (o'zingizning haqiqiy Worker manzilingizni kiriting).
5. Navigator → Expert Advisors → AL GOLD AI Bridge'ni chart ustiga qo'ying.
6. EA Inputs:
   - `InpWorkerURL`: Worker'ning haqiqiy HTTPS URL'i.
   - `InpBridgeToken`: Cloudflare'da yaratgan `MT5_BRIDGE_TOKEN` bilan aynan bir xil qiymat.
   - `InpBarsToSend`: kamida 200, odatiy qiymat 300.
   - Qolgan qiymatlar dastlabki holatda qolishi mumkin.
7. MT5'da Algo Trading'ni yoqing va terminalni internetga ulangan holda ochiq qoldiring.

EA MT5 terminali brokerdan ko'ra oladigan instrument nomlarini `SymbolsTotal(false)` orqali yuboradi. Kerakli instrument uchun tarixiy shamlar terminalda yuklangan bo'lishi kerak.

## 3. Ilova

1. AL GOLD AI sahifasini oching.
2. Worker URL maydoniga aynan shu Worker URL'ini kiriting va saqlang.
3. **Gateway holatini tekshirish** ni bosing.
4. **Instrumentlarni yangilash** ni bosing.
5. Ro'yxatdan instrument tanlang va AI tahlilni ishga tushiring.

## Muhim cheklovlar

- MT5 Android ilovasi Expert Advisor ishlatmaydi. Doimiy ishlash uchun Windows kompyuter yoki MT5 o'rnatilgan VPS kerak.
- Kompyuter/VPS o'chsa yoki MT5 uzilsa, bridge ham ma'lumot yubormaydi.
- `AL_GOLD_AI_Bridge.mq5` faqat ma'lumot uzatadi va order ochmaydi. Alohida DEMO executor prototipi mavjud, lekin MetaEditor kompilyatsiyasi va XM DEMO forward-test tugamaguncha undan foydalanmang.
- Real savdoni yoqishdan oldin alohida xavfsizlik tekshiruvlari va demo sinovlar talab qilinadi.
- Broker parolini EA inputiga, Worker secret'ga yoki GitHub'ga kiritmang. MT5 terminalining o'zida login qilingan bo'lishi kifoya.


## 4. DEMO order ijrosi (alohida EA)

`AL_GOLD_DEMO_Executor.mq5` — faqat DEMO hisobda ishlaydigan, mustaqil ijro EA. REAL va contest hisoblar kod ichida rad etiladi.

**Dastlabki xavfsiz holat:** `InpTradingEnabled=false`, `InpEmergencyStop=true`. EA hech qanday order ochmaydi. DEMO sinoviga tayyorlashda:
1. MT5 hisobingiz DEMO ekanini tekshiring.
2. MetaEditor’da executor faylini compile qiling.
3. EA Inputs’da aniq DEMO login (`InpExpectedLogin`) va server (`InpExpectedServer`) ni kiriting.
4. Dastlab `InpTradingEnabled=false` va `InpEmergencyStop=true` holatida ulab, Journal loglarini tekshiring.
5. Faqat alohida nazoratli DEMO sinovida `InpTradingEnabled=true` va `InpEmergencyStop=false` qiling.

EA 2% dan yuqori riskni qabul qilmaydi; lotni broker `OrderCalcProfit` hisobidan chiqaradi, broker minimal loti riskdan oshsa orderni bloklaydi. Har bir orderda broker-side SL va 2R TP bo‘lishi shart. Bitta symbol/magic pozitsiya, spread cheklovi, 2% kunlik equity drawdown to‘sig‘i, free-margin buferi va yopilgan sham signali ishlatiladi. STOP inputi yoqilganida yangi orderlar bloklanadi. Jonli kalendar ulanmagani sababli `InpManualNewsClearConfirmed` ham sukut bo‘yicha `false`; yangiliklar xavfsizligi qo‘lda tasdiqlanmaguncha order ochilmaydi.

Bu MetaEditor’da kompilyatsiya va broker DEMO hisobida amaliy tekshiruvdan o‘tmagan manba kodidir. Real hisob ijrosi mavjud emas va yoqilmaydi. Yangiliklar kalendari integratsiyasi tayyor bo‘lmaguncha EA avtomatik news blackoutni bajarmaydi; real hisobga ko‘chirish mumkin emas.
