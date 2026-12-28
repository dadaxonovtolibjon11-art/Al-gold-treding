# AL GOLD AI

Telefon uchun XM MT5 hisoblarini boshqarish va barcha mavjud MT5 instrumentlarini tahlil qilish paneli. Binance/BTC savdosi ushbu loyihaning bir qismi emas.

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

## XM MT5 ulanishi va cheklovlar

- DEMO va REAL hisob profillari alohida saqlanishi mumkin; profil qo‘shish brokerga haqiqiy ulanish degani emas.
- Instrumentlar ro‘yxati XM MT5 terminalidan bridge orqali olinishi mo‘ljallangan; Binance BTC endpointi yoki BTC savdosi ishlatilmaydi.
- XM MT5 Android ilovasida Expert Advisor (EA) ishga tushmaydi. EA bridge uchun desktop MT5 yoki Windows VPS kerak.
- XM chakana mijozlari uchun ochiq REST/FIX savdo API mavjudligi tasdiqlanmagan; ushbu loyiha hozir MT5 EA bridge yo‘lidan foydalanadi.
- `/health` Worker ishlayotganini, KV/secret sozlamalarini va MT5 EA heartbeat holatini bildiradi.
- `/api/market` MT5 market bridge ulanmaguncha ma’lumot bermaydi.
- `/api/mt5-ai-analyze` MT5 bridge’dan olingan haqiqiy snapshot talab qiladi; uydirma narxlar bilan tahlil qilinmaydi.
- Hozirgi Worker broker orderlarini yubormaydi. DEMO va REAL tugmalari hozircha profil/rejim tanlovidir; real savdo ijrosi yoqilmagan.
- Hech qachon API kalitini GitHub kodiga, brauzerga yoki chatga joylamang. Faqat Cloudflare Secret sifatida saqlang.
