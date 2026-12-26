# AL GOLD AI

Telefon uchun XM MT5 hisoblarini boshqarish va barcha mavjud MT5 instrumentlarini tahlil qilish paneli. Binance/BTC savdosi ushbu loyihaning bir qismi emas.

## AI provayderini sozlash

Cloudflare Worker endi NVIDIA NIM yoki OpenRouter bilan ishlaydi. NVIDIA ishlatish uchun Worker Secret `NVIDIA_API_KEY` ni kiriting va Text variable `AI_PROVIDER=nvidia` qo‘ying. Standart model `meta/llama-3.3-70b-instruct`; kerak bo‘lsa `NVIDIA_MODEL` orqali almashtiriladi. OpenRouter uchun `OPENROUTER_API_KEY` va ixtiyoriy `OPENROUTER_MODEL` ishlatiladi. Kalitlarni GitHub yoki brauzerga joylamang.

## OpenRouter ulanishini sozlash

1. Cloudflare Dashboard → Workers & Pages → mavjud Worker'ni oching.
2. Worker kodiga repodagi `worker.js` faylining to‘liq mazmunini joylang.
3. Settings → Variables and Secrets bo‘limida quyidagi Secret'ni yarating:
   - Name: `OPENROUTER_API_KEY`
   - Value: OpenRouter'dan olingan API kalit.
4. KV namespace yarating va Worker Bindings'da `MT5_DATA` nomi bilan ulang. Secrets sifatida `MT5_BRIDGE_TOKEN` va `OPENROUTER_API_KEY` kiriting. Ixtiyoriy: `OPENROUTER_MODEL` text variable; standart model: `openai/gpt-4o-mini`.
5. Save and Deploy qiling.
6. GitHub Pages ilovasini oching, Cloudflare Worker'ning haqiqiy HTTPS manzilini API manzili maydoniga kiriting va saqlang.
7. “OpenRouter AI holatini tekshirish” tugmasini bosing. U `/api/ai-status` va `/api/ai-test` endpointlari orqali kalit mavjudligini va haqiqiy API javobini tekshiradi.

## XM MT5 ulanishi va cheklovlar

- DEMO va REAL hisob profillari alohida saqlanishi mumkin; profil qo‘shish brokerga haqiqiy ulanish degani emas.
- Cloudflare Worker uchun KV binding `MT5_DATA` va Secret `MT5_BRIDGE_TOKEN` majburiy; MT5 EA faqat yopilgan shamlarni uzatadi. Instrumentlar ro‘yxati XM MT5 terminalidan bridge orqali olinadi; Binance BTC endpointi yoki BTC savdosi ishlatilmaydi.
- XM MT5 Android ilovasida Expert Advisor (EA) ishga tushmaydi. EA bridge uchun desktop MT5 yoki Windows VPS kerak.
- XM chakana mijozlari uchun ochiq REST/FIX savdo API mavjudligi tasdiqlanmagan; ushbu loyiha hozir MT5 EA bridge yo‘lidan foydalanadi.
- `/health` Worker ishlayotganini va AI secret mavjudligini bildiradi.
- `/api/market` MT5 market bridge ulanmaguncha ma’lumot bermaydi.
- `/api/mt5-ai-analyze` MT5 bridge’dan olingan haqiqiy snapshot talab qiladi; uydirma narxlar bilan tahlil qilinmaydi.
- Hozirgi Worker broker orderlarini yubormaydi. DEMO va REAL tugmalari hozircha profil/rejim tanlovidir; real savdo ijrosi yoqilmagan.
- Hech qachon API kalitini GitHub kodiga, brauzerga yoki chatga joylamang. Faqat Cloudflare Secret sifatida saqlang.


## DEMO execution safety

The separate `mt5/AL_GOLD_DEMO_Executor.mq5` source is a fail-closed DEMO-only executor prototype. It defaults to trading disabled and emergency STOP enabled, blocks non-DEMO accounts, requires an exact login/server allowlist, sizes from `OrderCalcProfit` with a 2% hard cap, and requires broker-side SL/TP. It is not considered production-ready until MetaEditor compilation and repeated XM DEMO forward tests pass. Real-account execution remains disabled.


## Economic calendar / News AI

Cloudflare Worker uses the Trading Economics economic-calendar API when `TRADING_ECONOMICS_API_KEY` is configured as a Worker Secret. The adapter filters medium/high-importance USD and United States events, caches valid responses briefly in `MT5_DATA`, and fails closed if the provider is missing or unavailable. High-importance USD events within 15 minutes before/after the event veto consensus. Setup instructions: `cloudflare/README.md`. The provider API may require a separate subscription; no API key is committed to this repository.
