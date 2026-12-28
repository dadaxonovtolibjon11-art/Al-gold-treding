# AL GOLD AI — Cloudflare Worker gateway

Worker nomi: `gold-ai-trading-api` (Cloudflare Workers). Asosiy entrypoint `worker.js`; `cloudflare/wrangler.toml` shu faylga yo‘naltirilgan.

## Kerakli Cloudflare sozlamalari

Cloudflare Dashboard → Workers & Pages → `gold-ai-trading-api` → Settings.

**1. KV binding**

- `Deploy AL GOLD AI Worker` GitHub Actions workflow endi `AL_GOLD_MT5_DATA` namespace'ini topadi yoki yaratadi va deploy konfiguratsiyasiga `MT5_DATA` binding sifatida ulaydi.
- Cloudflare API tokenida Workers Scripts Edit hamda Workers KV Storage Read/Edit ruxsatlari bo‘lishi kerak.
- Qo‘lda sozlasangiz: Storage & databases → KV namespace yarating, so‘ng Worker → Settings → Bindings → KV namespace, variable `MT5_DATA`.

**2. Secrets**

Settings → Variables and Secrets bo‘limida quyidagilarni Secret sifatida qo‘shing:

- `NVIDIA_API_KEY` — NVIDIA NIM kaliti (agar NVIDIA tanlansa).
- `OPENROUTER_API_KEY` — OpenRouter kaliti (muqobil provayder). Worker eski `OpenRouter_ap_key` nomini ham vaqtincha taniydi; yangi sozlashda `OPENROUTER_API_KEY` nomidan foydalaning.
- `APP_ACCESS_TOKEN` — web dashboard uchun alohida, uzun tasodifiy token. `MT5_BRIDGE_TOKEN` bilan bir xil bo‘lmasin.
- `MT5_BRIDGE_TOKEN` — o‘zingiz yaratgan uzun tasodifiy token; aynan shu token MT5 EA inputiga ham kiritiladi.

Ixtiyoriy text variable:

- `AI_PROVIDER` — `nvidia` yoki `openrouter`; NVIDIA kaliti mavjud bo‘lib OpenRouter kaliti bo‘lmasa, NVIDIA avtomatik tanlanadi.
- `NVIDIA_MODEL` — standart: `meta/llama-3.3-70b-instruct`.
- `OPENROUTER_MODEL` — OpenRouter standart modeli: `openai/gpt-4o-mini`.

NVIDIA `qwen/qwen2.5-coder-32b-instruct` modeli kod yozish vazifalari uchun; bozor tahlilida asosiy model sifatida Llama 3.3 70B tanlangan.


**3. Iqtisodiy kalendar (News AI)**

- `TRADING_ECONOMICS_API_KEY` — Trading Economics API kalitini Secret sifatida kiriting. Worker rasmiy API kalendar endpointidan USD va AQShning muhim iqtisodiy voqealarini oladi.
- Kalit bo‘lmasa, API xato qaytarsa yoki ma’lumot yaroqsiz bo‘lsa, News AI ishlamaydi va Risk Guard tasdiqni bloklaydi.
- Yuqori ahamiyatli USD voqeasi atrofidagi ±15 daqiqada konsensus majburiy ravishda bloklanadi.
- API alohida obuna/kalit talab qilishi mumkin. Kalitni kodga yoki GitHub’ga joylamang.

Kalitlar va tokenlarni GitHub kodi, HTML yoki chatga yozmang. Dashboard ichidagi API token maydoniga faqat `APP_ACCESS_TOKEN` qiymatini kiriting; u shu brauzerning local storage qismida saqlanadi. MT5 bridge tokenini dashboardga kiritmang.

## Deploy va tekshirish

- GitHub Actions → `Deploy AL GOLD AI Worker` workflow → Run workflow. Deploy qilishda `feature/market-analysis-core` branchini tanlang.
- Workflow uchun GitHub Actions Secret `CLOUDFLARE_API_TOKEN` kerak. Deploy workflow `MT5_DATA` KV namespace'ini avtomatik tayyorlaydi.
- Yoki Cloudflare Dashboard orqali ayni branchdagi `worker.js` kodini qo‘lda deploy qiling.
- Worker URL: `https://gold-ai-trading-api.<your-subdomain>.workers.dev`.
- `/health` endpointida `kv_configured: true`, `bridge_token_configured: true`, `ai_configured: true`, `calendar_configured: true` bo‘lishi kerak. Bu hali MT5 EA ulanganini anglatmaydi.

## XM MT5 read-only bridge

1. Windows kompyuter yoki Windows VPS'da XM MT5 desktop terminalini ochib DEMO hisobga kiring.
2. `mt5/AL_GOLD_AI_Bridge.mq5` faylini MetaEditor'da ochib compile qiling.
3. EA inputlarida `InpWorkerURL` ga Worker URL, `InpBridgeToken` ga `MT5_BRIDGE_TOKEN` qiymatini kiriting.
4. MT5 → Tools → Options → Expert Advisors → Allow WebRequest for listed URL bo‘limiga Worker HTTPS URL'ni qo‘shing.
5. EA'ni chartga qo‘ying, Algo Trading'ni yoqing. EA faqat instrument ro‘yxati va yopilgan shamlarni yuboradi; order ochmaydi, o‘zgartirmaydi yoki yopmaydi.
6. Telefonda GitHub Pages panelida Worker URL va `APP_ACCESS_TOKEN` qiymatini kiriting, sozlamalarni saqlang, instrumentlarni yangilang va AI tahlilini DEMO ma'lumotlari bilan tekshiring.

**Muhim:** XM MT5 Android ilovasi Expert Advisor ishga tushirmaydi. Telefon panel sifatida ishlaydi; EA uchun Windows desktop yoki Windows VPS kerak. GitHub Pages/Cloudflare Worker MT5 terminalini o‘zi ishga tushira olmaydi.

## API

- `GET /health` — Worker, KV binding va secret konfiguratsiyasi.
- `/api/ai-status`, `/api/ai-test`, `/api/economic-calendar`, `/api/mt5-symbols` va `/api/mt5-ai-analyze` dashboard endpointlari `Authorization: Bearer APP_ACCESS_TOKEN` talab qiladi.
- `GET /api/mt5-symbols` — EA yuborgan instrumentlar ro‘yxati.
- `POST /api/mt5-ai-analyze` — MT5'dan kelgan yopilgan shamlar asosida AI tahlili; deterministik EMA/RSI/ATR, FVG va Order Block konteksti qaytariladi.
- `GET /api/economic-calendar` — Trading Economics'dan USD/AQSh iqtisodiy voqealari; KV cache va yangilik xavfi holati.
- `POST /api/ai-test` va `GET /api/ai-status` — OpenRouter ulanishini tekshirish.

**Xavfsizlik chegarasi:** hozirgi Worker brokerga order yubormaydi. DEMO/REAL tanlovi faqat interfeys profili; real savdo ijrosi yoqilmagan. AI tahlili foyda kafolati yoki savdo buyrug‘i emas.
