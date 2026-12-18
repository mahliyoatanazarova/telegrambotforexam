# Telegram hujjat-quiz boti

NestJS va grammY asosidagi bot: foydalanuvchi hujjat yuboradi, matn ajratib olinadi va AI yordamida ko‘p tanlovli test tuziladi. Savollarga Telegram inline tugmalari bilan javob beriladi.

## Qo‘llab-quvvatlanadigan formatlar

PDF, DOC, DOCX, TXT, MD, CSV va HTML. Fayl hajmi standart holatda 15 MB bilan cheklangan (`MAX_UPLOAD_MB`). PDF/DOC/DOCX fayllar uchun matn ajratish server ichida amalga oshadi.

## Ishga tushirish

1. Node.js 20 yoki yangirog‘ini o‘rnating.
2. `.env.example` faylidan `.env` nusxa oling.
3. `.env` ichida `BOT_TOKEN` va `AI_API_KEY` qiymatlarini o‘zingiz kiriting. `AI_BASE_URL` faqat OpenAI-compatible boshqa provayder ishlatilganda kerak.
4. `npm install` va so‘ng `npm run start:dev` bajaring.

`BOT_TOKEN` bo‘sh bo‘lsa bot ataylab ishga tushmaydi. Haqiqiy tokenlarni Git’ga yubormang.

## Foydalanish

- `/start` — botni boshlash va limitni ko‘rish.
- `/myid` — Telegram ID raqamini shaxsiy chatda ko‘rish; uni `.env` dagi `ADMIN_IDS` ga kiriting.
- `/admin` — admin buyruqlari (faqat ruxsatli adminning shaxsiy chatida).
- `/users` — foydalangan foydalanuvchilar ro‘yxati; faqat `ADMIN_IDS` dagi adminlarga shaxsiy chatda yuboriladi.
- Fayl yuborish — test yaratish.
- Savol tugmalaridan javob tanlash — natijani ko‘rish.

Hozircha har bir foydalanuvchiga bitta bepul quiz beriladi. Keyingi hujjat yuborilganda bot premium obunaga oid xabar ko‘rsatadi. Tarif to‘lovi yoki premium faollashtirish integratsiyasi kiritilmagan.

## Kanal va guruhlar

Bot guruh/kanalga qo‘shilgach, kerakli huquqlarni bering. Telegram kanal postlarini bot faqat kanal administratori bo‘lganda (va tegishli update’lar Telegram tomonidan yetkazilganda) oladi. Bot yuklangan hujjatni ko‘rib, quizni shu chatga chiqarishga harakat qiladi. Eng ishonchli ishlatish usuli — foydalanuvchilarning bot bilan shaxsiy chatida hujjat yuborishi; kanal postlari uchun botni administrator qilib, maxfiylik/huquq sozlamalarini tekshiring.

## Muhim cheklovlar va keyingi ulash

- Foydalanuvchi quiz hisoblagichi hozir xotirada saqlanadi va qayta ishga tushganda tozalanadi. Ishlab chiqarish muhitida `UsageService` o‘rniga o‘zingiz tanlagan DB/repository ulanishini qo‘shing.
- Admin IDlarini `.env` dagi `ADMIN_IDS` ga vergul bilan ajratib kiriting (masalan, `123456789,987654321`). Telegram user ID raqamlarini `@username` emas, o‘zini yozing. Bot faqat `/start` yuborgan yoki hujjat jo‘natgan foydalanuvchilarni xotirada ro‘yxatlaydi; bot qayta ishga tushganda ro‘yxat tozalanadi.
- `/users` faqat adminning shaxsiy chatida ishlaydi; guruh/kanalda ro‘yxat hech qachан yuborilmaydi. Saqlanadigan ma’lumotlar Telegram ID, ism, username, oxirgi faollik va quizlar soni; fayl mazmuni saqlanmaydi.
- Fayl yuklashdan oldin hajm tekshiriladi; faqat e’lon qilingan formatlar qabul qilinadi. Fayl serverga doimiy saqlanmaydi.
- AI provayder kaliti majburiy; kalitsiz hujjatdan savol generatsiyasi ishlamaydi.
- Premium uchun to‘lov, obuna muddati va foydalanuvchi huquqini tasdiqlash mexanizmi ataylab qo‘shilmagan — buni o‘zingiz ulaysiz.
- Telegram bot kanalda oddiy foydalanuvchi nomidan kanalga post yozolmaydi; kanalga chiqarish uchun botga administrator huquqi kerak bo‘lishi mumkin.
