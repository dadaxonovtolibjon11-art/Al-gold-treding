# AL GOLD AI — Cloudflare sozlamalari (UZ)

Ushbu loyiha Worker kodida quyidagi nomlar aniq ishlatiladi. Cloudflare Dashboard → Workers & Pages → gold-ai-trading-api → Settings → Variables and Secrets → Production.

## 1. OpenRouter kaliti

Secret yarating:
- **Name:** `OPENROUTER_API_KEY`
- **Value:** OpenRouter hisobingizdan olingan API key

Nomni aynan katta harflar va pastki chiziqlar bilan yozing. `openrouter api key`, `OPENROUTER KEY` yoki boshqa nomlar kod tomonidan o'qilmaydi.

Ixtiyoriy model o'zgaruvchisi:
- **Name:** `OPENROUTER_MODEL`
- **Value:** `openai/gpt-4o-mini`

## 2. KV binding

Settings → Bindings ichida:
- **Variable name:** `MT5_DATA`
- **Type:** KV namespace
- **Namespace:** yaratilgan AL GOLD KV namespace
- Production muhitiga ulangan bo'lishi kerak.

## 3. MT5 bridge token

Secret:
- **Name:** `MT5_BRIDGE_TOKEN`
- **Value:** o'zingiz yaratgan uzun, tasodifiy maxfiy token

Aynan shu token MT5 EA sozlamasiga ham kiritiladi. Uni chatga, GitHub kodiga yoki ommaviy joyga joylamang.

## 4. Deploy va tekshiruv

Secret yoki binding o'zgargach Worker'ni qayta deploy qiling. So'ng quyidagi manzillarni oching (WORKER_URL o'rniga o'zingizning Worker domeningiz):

- `WORKER_URL/health` — `ai_configured:true`, `kv_configured:true`, `bridge_token_configured:true` bo'lishi kerak.
- `WORKER_URL/api/ai-status` — `configured:true` bo'lishi kerak.

AI ulanishini saytdagi **AI ulanishini tekshirish** tugmasi bilan sinang. Bu endpoint OpenRouter'ga kichik sinov so'rovi yuboradi.

## 5. 7 ta modul ishlashi uchun

AI kaliti mavjud bo'lishining o'zi yetmaydi. Haqiqiy XM MT5 instrumentlari va sham ma'lumotlari uchun desktop MT5 yoki Windows VPS'da `mt5/AL_GOLD_AI_Bridge.mq5` EA ishlashi, Algo Trading yoqilishi va EA'ga Worker URL uchun WebRequest ruxsati berilishi kerak. Android MT5 ilovasi EA'ni ishga tushirmaydi.

Hozirgi Worker faqat tahlil qiladi; brokerga real order yuborish o'chirilgan. Maxfiy kalitlarni frontendga yoki GitHub'ga yozmang.
