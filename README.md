# AL GOLD AI

Telefon uchun XAUUSD tahlil paneli va Cloudflare Worker API.

## OpenRouter ulanishini sozlash

1. Cloudflare Dashboard → Workers & Pages → mavjud Worker'ni oching.
2. Worker kodiga repodagi `worker.js` faylining to‘liq mazmunini joylang.
3. Settings → Variables and Secrets bo‘limida quyidagi Secret'ni yarating:
   - Name: `OPENROUTER_API_KEY`
   - Value: OpenRouter'dan olingan API kalit.
4. Ixtiyoriy: `OPENROUTER_MODEL` nomli text variable qo‘shing. Standart model: `openai/gpt-4o-mini`.
5. Save and Deploy qiling.
6. GitHub Pages ilovasini oching, Cloudflare Worker'ning haqiqiy HTTPS manzilini API manzili maydoniga kiriting va saqlang.
7. “OpenRouter AI holatini tekshirish” tugmasini bosing. U `/api/ai-status` va `/api/ai-test` endpointlari orqali kalit mavjudligini va haqiqiy API javobini tekshiradi.

## Hozirgi cheklovlar

- `/health` Worker ishlayotganini va AI secret mavjudligini bildiradi.
- `/api/binance/klines?symbol=BTCUSDT&interval=15m&limit=200` bepul Binance public API orqali BTCUSDT shamlarini qaytaradi; faqat bozor ma’lumotini o‘qiydi, order yubormaydi.
- `/api/market` ataylab 503 qaytaradi: MT5 market bridge ulanmagan.
- `/api/ai-analyze` ham bridge ulanmaguncha bloklangan. Sun’iy narxlar bilan tahlil yoki order bajarilmaydi.
- Bu Worker hech qanday broker orderini yubormaydi.
- Hech qachon API kalitini GitHub kodiga, brauzerga yoki chatga joylamang. Faqat Cloudflare Secret sifatida saqlang.
