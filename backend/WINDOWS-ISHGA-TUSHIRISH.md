# AL GOLD AI — Windows ishga tushirish

## Talablar
- Windows 10/11, 64-bit.
- Python 3.11 (64-bit).
- XM MT5 desktop terminali va XM hisobiga kirish.
- Internet.

## Birinchi sozlash
1. GitHub loyihasini kompyuterga ZIP qilib yuklab oling va oching.
2. MT5 desktop terminalini o'rnating, XM hisobiga kiring.
3. Market Watch oynasida oltin instrumentining aniq nomini ko'ring (masalan, XAUUSD yoki broker suffixli nom).
4. `backend` papkasini oching.
5. `1-SETUP-WINDOWS.bat` faylini ishga tushiring.
6. Ochilgan `.env` faylida `AL_GOLD_API_TOKEN` uchun uzun tasodifiy maxfiy qiymat kiriting. `MT5_SYMBOL` ni Market Watch dagi aynan shu nomga o'zgartiring. Faylni saqlang.

## Ishga tushirish
1. XM MT5 terminali ochiq va hisobga ulangan bo'lsin.
2. `2-START.bat` faylini ishga tushiring.
3. Brauzerda `http://127.0.0.1:8787/api/health` manzilini oching. Backend ishlayotganini ko'rsatuvchi javob chiqishi kerak.

## Muhim xavfsizlik
- `.env` faylini hech qachon GitHub'ga yuklamang yoki tokenni hech kimga yubormang.
- Hozirgi backend faqat MT5 dan ma'lumot o'qiydi va tahlil qiladi. U BUY/SELL order yubormaydi; real savdo va avtomatik ijro o'chirilgan.
- `127.0.0.1` faqat shu kompyuter ichida ishlaydi. GitHub Pages sayti boshqa qurilmadan bu manzilga ulana olmaydi.
- Telefon orqali masofadan foydalanish uchun keyinchalik HTTPS, autentifikatsiya va himoyalangan server/proxy kerak. Port 8787 ni internetga bevosita ochmang.
- XM MT5 dagi oltin instrumenti nomi brokerga qarab farq qilishi mumkin.
