# AL GOLD AI — XM MT5 Bridge (Uzbek)

Bu ko'prik **faqat o'qish va tahlil** uchun. EA order ochmaydi, o'zgartirmaydi yoki yopmaydi.

## Arxitektura

1. Cloudflare Worker ilovaning API'si bo'ladi.
2. Cloudflare Workers KV binding nomi `MT5_DATA` bo'ladi.
3. Maxfiy `MT5_BRIDGE_TOKEN` Worker secret va MT5 EA inputida bir xil bo'ladi.
4. MT5 desktop terminalidagi EA broker terminalida mavjud instrumentlar ro'yxatini yuboradi.
5. Ilova tahlil so'raganda Worker MT5 EA'ga symbol/timeframe so'rovini navbatga qo'yadi; EA shamlarni olib Worker'ga qaytaradi.
6. Worker OpenRouter orqali tahlil qiladi.

## 1. Cloudflare sozlamalari

1. Cloudflare Dashboard → Workers & Pages → AL GOLD AI Worker → **Settings**.
2. **Bindings** → Add → **KV namespace**.
3. Variable name: `MT5_DATA`; yangi KV namespace yarating yoki tanlang.
4. **Variables and Secrets** bo'limida `MT5_BRIDGE_TOKEN` nomli **Secret** yarating. Kuchli tasodifiy token ishlating. Uni chatga yoki GitHub'ga joylamang.
5. Mavjud `OPENROUTER_API_KEY` secret saqlanganini tekshiring; uning qiymatini hech kimga yubormang.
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
- EA faqat ma'lumot uzatadi. Savdo ijrosi, demo orderlar va avtomatik savdo bu versiyada yoqilmagan.
- Real savdoni yoqishdan oldin alohida xavfsizlik tekshiruvlari va demo sinovlar talab qilinadi.
- Broker parolini EA inputiga, Worker secret'ga yoki GitHub'ga kiritmang. MT5 terminalining o'zida login qilingan bo'lishi kifoya.

## 7-modul consensus ruxsati (yangi xavfsizlik darvozasi)

DEMO executor endi mustaqil EMA signali bilan order ochmaydi. Har bir kirishdan oldin MT5 terminalining umumiy fayllar papkasida `AL_GOLD_CONSENSUS.txt` bo‘lishi shart. Fayl bitta satr va quyidagi 7 maydondan iborat:

```text
<unix_timestamp>|<symbol>|<timeframe>|<BUY_BIAS yoki SELL_BIAS>|<kamida 3>|PASS|CLEAR
```

Misol (faqat format namunasi, haqiqiy savdo signali emas):
```text
1798500000|XAUUSD|PERIOD_M5|BUY_BIAS|4|PASS|CLEAR
```

- Vaqt tamg‘asi server vaqtiga nisbatan ko‘pi bilan 90 soniya eski bo‘lishi kerak.
- Symbol va timeframe aynan chart hamda EA sozlamasiga mos kelishi shart.
- Kamida 3 ta yo‘nalish moduli, Risk Guard `PASS` va News `CLEAR` bo‘lmasa order bloklanadi.
- Fayl o‘qilgach darhol o‘chiriladi; ruxsat bir martalik va qayta ishlatilmaydi.
- Backend faylni faqat 3+ mos yo‘nalish moduli, Risk Guard `PASS` va News `CLEAR` bo‘lganda yaratadi. Hozir iqtisodiy kalendar ulanmagan va News holati `UNAVAILABLE`; shu sababli haqiqiy backend so‘rovlari ruxsat bermaydi.
- Backend ishlayotgan Windows kompyuterda `MT5_COMMON_FILES_DIR` muhit o‘zgaruvchisini MT5 terminalining **Common\\Files** papkasiga sozlang. Papka mavjud bo‘lishi shart; backend uni avtomatik taxmin qilmaydi.
- Har yangi tahlilda oldingi ruxsat avval bekor qilinadi. Yangi ruxsat vaqt tamg‘asi bilan atomik yoziladi va EA tomonidan bir marta o‘qilib o‘chiriladi.
- Ruxsat faylini qo‘lda yaratish yoki tahrirlash mumkin emas. Generator ruxsat bermasa, DEMO executor savdo qilmaydi.
