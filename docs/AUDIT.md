# MyCloud mijoz kabineti — loyiha auditi va yo'l xaritasi

**Sana:** 2026-12-22 · **Ko'lam:** `mycloud-user-main` repozitoriysi (React frontend) + yangi yozilgan `backend/`
**Rollar:** loyiha menejeri · QA/tester · frontend dasturchi · backend dasturchi

---

## 1. Qisqa xulosa (menejer uchun)

| Ko'rsatkich | Holat |
|---|---|
| Frontend sahifalari | Audit vaqtida 6 ta sahifa mock edi. **Hozir barchasi API bilan ishlaydi** (Sprint 1), 3 tilga to'liq tarjima qilingan |
| Backend | Repozitoriyda yo'q edi (tashqi `api-test.mycloud.uz` ga bog'langan). **Endi `backend/` da to'liq Django REST API yozildi**: 50+ endpoint, 41 avtomatik test, Docker |
| Production'ga tayyorlik | **Portfolio demo sifatida — to'liq tayyor** (barcha sahifalar jonli, to'lov demo rejimda). Haqiqiy biznes uchun **taxminan 60%.** Ro'yxatdan o'tish → buyurtma → hisob-faktura → balansdan to'lov oqimi ishlaydi. Onlayn to'lov (Click/Payme), xizmatni avtomatik ishga tushirish (provisioning) va fiskal chek yo'q |
| Eng katta 3 xavf | ① Frontend narxni o'zi hisoblab yuboradi va ro'yxat validatsiyasi ishlamaydi (backend endi himoya qiladi, frontend tuzatilishi kerak) · ② Onlayn to'lov integratsiyasi yo'q — daromad faqat qo'lda tasdiqlanadi · ③ Pasport/JShShIR kabi shaxsiy ma'lumotlar — qonunchilik talablari (§4.1, SEC-05) |

**Tavsiya:** keyingi 1 hafta — frontendni yangi backendga ulash va 7 ta kritik/yuqori xatoni tuzatish (Sprint 0, §7).
Shundan so'ng yopiq beta-test o'tkazish mumkin.

---

## 2. Inventarizatsiya: sahifalar holati

| Sahifa (marshrut) | Holat | Izoh |
|---|---|---|
| Kirish / Ro'yxat (`/auth/sign-in`) | API ✅ | Validatsiya chaqirilmaydi (FE-01), geo kaskad noto'g'ri (FE-07) |
| Parolni tiklash (`/auth/reset-password`) | API ✅ | Avto-login faqat shu brauzerda ishlaydi (FE-18) |
| Email tasdiqlash (`/auth/confirm-email`) | API ✅ | URL qattiq yozilgan (FE-04) |
| Buyurtma / katalog (`/admin/order`) | API ✅ | Xizmat turi nom bo'yicha aniqlanadi (FE-05), `cart: 1` (FE-06) |
| Savat (`/admin/cart`) | API ✅ | Checkout atomik emas (FE-03), kupon soxta (FE-14), jami summa noto'g'ri (FE-13) |
| Mening buyurtmalarim (`/admin/my-orders`) | API ✅ | — |
| Xizmatlar (`/admin/order-services`) | API ✅ | "To'lash", "Eksport" tugmalari ishlamaydi |
| Xizmat tafsiloti (`/admin/order-services/:id`) | API ✅ | URL qattiq yozilgan (FE-04), "Boshqarish" tugmalari ishlamaydi |
| Profil (`/admin/profile`) | API ✅ | PATCH formati (FE-09) |
| Bosh sahifa (`/admin/default`) | ❌ Mock | Statik raqamlar → `/dashboard/summary/` |
| Hisob-fakturalar (`/admin/invoices`) | ❌ Mock | Dollar belgisi bilan namunaviy ma'lumot → `/billing/invoices/` |
| To'lovlar (`/admin/payments`) | ❌ Mock | → `/billing/transactions/`, balans to'ldirish yo'q |
| Support (`/admin/support/help`) | ❌ Statik | "New Ticket" modalida yuborish yo'q → `/support/tickets/` |
| E'lonlar, Bilimlar bazasi | ❌ Statik | → `/support/announcements/`, `/support/knowledge/` |
| Services (`/admin/services`) | ❌ Statik | Ma'nosi `order` sahifasi bilan takrorlanadi |
| Email namunalari (`/admin/email/*`) | ❌ Statik | Dashboard'dan havola bor, real xabarlar emas |
| RTL layout, Marketplace/NFT, Tables | 🗑 Shablon qoldig'i | Horizon UI shablonidan qolgan, o'chirish kerak (FE-23) |

---

## 3. Bajarilgan ish: backend

`backend/README.md` da to'liq hujjat va endpoint jadvali bor. Qisqacha:

- **Stack tanlovi:** frontend kutgan javob shakllari (`{access, refresh}`, `{detail}`, `{count, next, results}`,
  `/ru/`, `/en/` prefikslari, oxirida `/` siz URL'lar) Django REST Framework + SimpleJWT ga xos — shu stack tanlandi,
  shunda frontendni deyarli o'zgartirmasdan ulash mumkin.
- **Mos keluvchanlik:** frontend chaqiradigan barcha 30 ta endpoint aynan shu yo'l va shu formatda ishlaydi.
  Frontenddagi ayrim xatolar uchun backendda "yumshatgich"lar qo'shildi (masalan, `parseFloat` yo'qotgan
  nollarni tiklash, profil PATCH'dagi `individual.birthdate` kalitlari, `cart: 1` ni e'tiborsiz qoldirish).
- **Yangi imkoniyatlar** (mock sahifalar uchun): hisob-faktura, tranzaksiyalar, balansdan to'lov, dashboard
  statistikasi, kupon, support tiketlari, e'lonlar, bilimlar bazasi, atomik checkout, logout.
- **Xavfsizlik:** narx serverda hisoblanadi; barcha resurslarda egalik tekshiruvi; JWT rotatsiya + blacklist;
  auth/email endpointlarida rate-limit; email mavjudligini oshkor qilmaslik; production'da HTTPS/HSTS/secure cookie.
- **Admin panel:** katalog va narxlar, foydalanuvchilar, bank o'tkazmasini tasdiqlash, tiketlarga javob.

### Testlash paytida topilgan va tuzatilgan backend xatolari
- Email shablonlarida `&` → `&amp;` ga aylanib, tasdiqlash/parol tiklash havolalari buzilardi (autoescape).
- Pasport seriyasi kichik harfda kelsa (`"aa"`), model validatori upper-case'dan oldin ishlab rad etardi.
- Dashboard'da `Sum("total")` va `total=` kaliti to'qnashuvi (500 xato).

---

## 4. Topilgan kamchiliklar

Darajalar: **Kritik** — pul/xavfsizlik/asosiy oqim buziladi · **Yuqori** — foydalanuvchi muammoga duch keladi ·
**O'rta** — noto'g'ri xatti-harakat yoki texnik qarz · **Past** — kosmetik.

### 4.1 Xavfsizlik va muvofiqlik (SEC)

| ID | Daraja | Muammo | Holat / Yechim |
|---|---|---|---|
| SEC-01 | Kritik | Narx mijoz tomonda hisoblanib yuboriladi (`order/index.jsx:214` → `configs.plan_details`); savat jami ham shundan (`Cart/index.jsx:460`) | **Backendda yopildi**: narx serverda qayta hisoblanadi (test bilan tasdiqlangan). Frontend `price_per_month`/`total_price` ni ko'rsatishi kerak |
| SEC-02 | Yuqori | JWT tokenlar `localStorage` da — XSS bo'lsa o'g'irlanadi | Qisqa muddatli access (15 daqiqa) va rotatsiya qo'yildi. Keyingi qadam: CSP sarlavhasi; ideal — refresh token'ni httpOnly cookie'da saqlash |
| SEC-03 | Yuqori | Boshqa foydalanuvchi buyurtmasi/savatiga kirish (IDOR) xavfi | **Backendda yopildi**: barcha so'rovlar egalik bo'yicha filtrlanadi (testlar bor) |
| SEC-04 | O'rta | `.env` git'ga qo'shilgan (`.gitignore` faqat `.env.local` ni chiqaradi) | Hozir faqat URL, lekin kelajakda kalit tushib qolishi mumkin. `.env` ni ignore qilib, `.env.example` qoldirish |
| SEC-05 | Yuqori | Pasport, JShShIR, bank rekvizitlari saqlanadi | O'zR "Shaxsga doir ma'lumotlar to'g'risida"gi qonuni (O'RQ-547) va unga kiritilgan o'zgarishlar bo'yicha O'zbekiston fuqarolari ma'lumotlari O'zbekiston hududidagi serverlarda saqlanishi talab qilinadi — **yurist bilan tasdiqlash kerak**. Shuningdek: shifrlash (at-rest), kirish jurnali, saqlash muddati siyosati, rozilik matni |
| SEC-06 | O'rta | Login/parol tiklashda bruteforce himoyasi yo'q edi | **Backendda yopildi**: `auth` 10/min, `email` 5/soat |
| SEC-07 | Past | Cookie banner "foydalanishni davom ettirsangiz rozisiz" deydi va umuman ulanmagan (`CookieConsent.jsx` hech qayerda ishlatilmaydi) | Huquqiy matnni tekshirish va komponentni ulash |

### 4.2 Frontend xatolari (FE)

> **Holat (2026-12-22, Sprint 0):** frontend yangi Django backendga ulandi. Barcha so'rovlar
> yagona klient [`src/service/api.js`](../src/service/api.js) orqali o'tadi.
> Qator raqamlari Sprint 0 dan **oldingi** kod holatiga tegishli.
>
> - **Yopildi:** FE-01, FE-02, FE-03, FE-04, FE-05, FE-06, FE-07, FE-08, FE-10, FE-11, FE-14, FE-16, FE-18, FE-19.
> - **Qisman:**
>   - FE-12 — savat bitta so'rovda 100 tagacha element yuklaydi, backend chegarasi esa 50.
>   - FE-13 — jami summa endi server `total_price` dan olinadi; "soliq bilan" yozuvi hali qolgan.
>   - FE-21 — telefon namunasi tuzatildi; "Meni eslab qol" hali ishlamaydi.
> - **Qolgan:** FE-09, FE-17, FE-20, FE-22, FE-23, FE-24.
>
> **Sprint 1 (2026-12-22):** FE-15 yopildi. Dashboard, Invoices, Payments, Support, E'lonlar,
> Bilimlar bazasi va "Xizmatlar" sahifalari backendga ulandi. Mock ma'lumot qolmadi.
>
> - Invoices sahifasida 4 usul bor:
>   - balansdan to'lash;
>   - Click va Payme (redirect);
>   - bank o'tkazmasi (rekvizit va to'lov maqsadi ko'rsatiladi).
> - Payments sahifasi:
>   - tranzaksiyalar, qidiruv va CSV eksport;
>   - balansni onlayn to'ldirish: yangi `POST /billing/top-up/` va `GET /billing/summary/`.
>   - Depozit `pending` bo'lib yaratiladi va admin panelda tasdiqlanadi. Avtomatik tasdiqlash BE-01 (callback'lar) bilan keladi.
> - Support: tiket yaratish, yozishma, javob, yopish.
> - Bilimlar bazasi: qidiruv va kategoriyalar.
> - Topilgan va tuzatilgan xatolar:
>   - Qidiruv faqat joriy til ustunida ishlardi, tarjimasi yo'q maqola `/en/` da topilmasdi. Endi barcha til ustunlari bo'yicha qidiradi, test qo'shildi.
>   - `/admin/support` menyu havolasi bo'sh sahifa ochardi. Endi `/admin/support/help` ga yo'naltiradi.
> - Brauzerda tekshirildi. Tekshirilgan ketma-ketlik:
>   - Dashboard real raqamlarni ko'rsatadi.
>   - Balans 0 bo'lganda balansdan to'lash o'chirilgan.
>   - Click sozlanmagan bo'lsa tushunarli xabar chiqadi.
>   - Bank rekvizitlari ko'rsatiladi.
>   - Balans 600 000 ga to'ldirilib, 554 850 lik hisob balansdan to'landi:
>     - hisob-faktura `paid` bo'ldi;
>     - xizmat `active` bo'ldi;
>     - Payments sahifasida qoldiq 45 150.
>   - Tiket yaratildi, javob yozildi va yopildi.
>   - E'lonlar va bilimlar bazasi (qidiruv, maqolani ochish) ishladi.
>
> Brauzerda tekshirildi:
> - ro'yxatdan o'tish (validatsiya, kaskad, boshlang'ich nollar) va login;
> - tarif → savat (server narxi) → kupon → bitta `/orders/checkout/` so'rovi → hisob-faktura;
> - access token eskirganda refresh bir marta chaqirilishi va so'rovlar qayta yuborilishi;
> - logout (refresh token bekor qilinadi).
>
> **Sprint 1.5 (2026-12-22): demo to'lov va tozalash.** Loyiha portfolio uchun, shuning uchun haqiqiy
> Payme/Click integratsiyasi (BE-01) kechiktirildi. Oxirgi qadam — to'lov shlyuziga o'tish — demo rejimda ishlaydi.
>
> - **Demo to'lov** (`PAYMENT_DEMO_MODE=true`):
>   - Click/Payme `redirect_url` o'rniga imzolangan sessiya bilan `/demo-pay` sahifasi ochiladi.
>   - Sessiya 30 daqiqa amal qiladi va foydalanuvchiga bog'langan.
>   - Sahifada aniq "DEMO" belgisi bor; karta ma'lumoti so'ralmaydi.
>   - "To'lash" haqiqiy callback ishlatadigan servislar orqali o'tadi: hisob-faktura `paid`, xizmat `active` bo'ladi, depozit tasdiqlanadi.
>   - "Bekor qilish" depozitni `failed` qiladi.
>   - Natija sahifaga `?payment=paid|cancelled` banner bilan qaytadi.
>   - Savatchada Click/Payme tanlansa, checkout'dan so'ng darhol to'lov sahifasiga o'tiladi.
> - **Yopildi:** FE-09, FE-12, FE-13, FE-17, FE-20, FE-21, FE-22, FE-23, FE-24; backendda BE-05 (oddiy variant).
> - **i18n (FE-22):**
>   - barcha matnlar `t()` orqali; 475 kalit uchala tilda;
>   - `npm run i18n:check` yetishmagan kalitni topadi, Jest testi ham tekshiradi;
>   - brauzer tili `en-US`/`ru-RU` qisqa kodga keltiriladi (avval o'zbek bayrog'i bilan inglizcha matn chiqardi);
>   - sana va summalar bir xil formatda (`22.12.2026`, `1 234 567 so'm`).
> - **Tozalash (FE-23):**
>   - 77 ta ishlatilmaydigan shablon fayli o'chirildi (RTL, marketplace, tables, chartlar va h.k.);
>   - 18 ta keraksiz paket olib tashlandi (Chakra, Emotion, ApexCharts, zustand, emailjs, google-oauth va boshqalar);
>   - build **0 ta ogohlantirish** bilan o'tadi (avval 44 ta).
> - Brauzer tekshiruvida topilib tuzatilgan xatolar:
>   - "Jami chiqim"ga Click orqali to'langan summa ham qo'shilardi, shuning uchun kirim − chiqim ≠ balans edi. Endi faqat balansni o'zgartirgan tranzaksiyalar hisoblanadi, test qo'shildi.
>   - Savatchadagi checkout to'lov sahifasiga o'tmasdi.
>   - Tarif sahifasida `add_to_cart` kaliti va formatlanmagan narx chiqardi.
>   - Brauzerdagi o'zbekcha sana `2026 M12 22` ko'rinishida chiqardi.
> - **Tekshirildi** (brauzer, 3 tilda):
>   - "Meni eslab qol" o'chiq bo'lsa token faqat `sessionStorage`da saqlanadi;
>   - tarif → savat → Click → demo sahifa → to'lov → xizmat `active`;
>   - hisob-fakturani Click orqali to'lash;
>   - Payme orqali to'ldirish → bekor qilish (balans o'zgarmadi);
>   - kutilayotgan xizmatni bekor qilish;
>   - 404 sahifasi.
> - Testlar: backend 41 ta, frontend 7 ta (Jest).

| ID | Daraja | Muammo (fayl:qator) | Yechim |
|---|---|---|---|
| FE-01 | **Kritik** | Ro'yxat validatsiyasi natijasi ishlatilmaydi: `const validationError = validateInputs();` keyin hech qayerda tekshirilmaydi (`SignIn.jsx:318`) | `if (validationError) { toast.error(validationError); return; }`. Backend endi validatsiya qiladi, lekin UX uchun frontend ham kerak |
| FE-02 | Kritik | Narx frontendda hisoblanadi (SEC-01) | Server qaytargan `price_per_month`, `total_price`, `/shopping-cart/auth-user-cart/` dagi `total` dan foydalanish |
| FE-03 | Yuqori | Checkout atomik emas: buyurtma yaratiladi, keyin N ta parallel so'rov, `clearCart()` kutilmaydi, xato bo'lsa faqat `console.error` (`Cart/index.jsx:306-389`). Yarim buyurtma va bo'sh savat qolishi mumkin; `reason: "test reason"` (`:319`) | Bitta so'rov: `POST /orders/checkout/` (savat → buyurtma + invoys, tranzaksiya ichida). Xatoni foydalanuvchiga ko'rsatish |
| FE-04 | Yuqori | API manzili 4 joyda qattiq yozilgan: `App.jsx:43,76`, `navbar/index.jsx:13`, `OrderServiceDetail.jsx:27` | Hammasini `process.env.REACT_APP_API_URL` va yagona API klientga o'tkazish |
| FE-05 | Yuqori | Xizmat turi tarif *nomidan* aniqlanadi: `name.includes("host")`, `"vps"` (`order/index.jsx:166-175, 193-235`) — "Hosting-VPS" kabi nom hamma narsani buzadi | Backend `kind` maydonini qaytaradi (`hosting/vps/vds/colocation/other`) — shundan foydalanish |
| FE-06 | Yuqori | `cart: 1` qattiq yozilgan (`order/index.jsx:212`) | Maydonni olib tashlash (backend uni e'tiborsiz qoldiradi) |
| FE-07 | Yuqori | Geo kaskad noto'g'ri: davlat id'si `city_with_districts/{id}` ga yuboriladi va bitta "shahar" qaytadi — foydalanuvchi viloyatni tanlay olmaydi (`SignIn.jsx:188`, `profile/index.jsx:155,209`) | `GET /common/geolocation/countries/{id}/regions` → `GET /common/geolocation/regions/{id}` (tumanlar bilan) |
| FE-08 | O'rta | `parseFloat()` JShShIR va pasport raqamidagi boshlang'ich nollarni yo'qotadi (`SignIn.jsx:371,373`); pasport raqami standart qiymati `1234567` (`:128`) | Satr sifatida yuborish; standart qiymatni `""` qilish (backend vaqtincha nolni tiklaydi) |
| FE-09 | O'rta | Profil PATCH `"individual.birthdate"` kabi nuqtali kalitlar yuboradi (`profile/index.jsx:251`) | ✅ `{individual: {...}}` shaklida yuboriladi |
| FE-10 | O'rta | 4 ta alohida axios/fetch klient, token yangilash 3 joyda takrorlangan; Cart/Order/Orders sahifalarida 401 umuman qayta ishlanmaydi → 15 daqiqadan keyin xatolar. `src/service/api.js` bo'sh | Bitta `api.js`: baseURL, til prefiksi, refresh-navbat bilan interceptor, 401 → login |
| FE-11 | O'rta | VDS konfiguratsiyasi qattiq yozilgan `os: 0, vcpu: 1…` (`Cart/index.jsx:350`) | Checkout endpointiga o'tilsa muammo yo'qoladi |
| FE-12 | O'rta | "Ko'proq yuklash" o'sha birinchi sahifani qayta yuklaydi — `fetchCartItems(url)` url'ni e'tiborsiz qoldiradi (`Cart/index.jsx:72-81, 218`) | ✅ `next` URL bilan keyingi sahifa qo'shiladi (takrorlar olib tashlanadi) |
| FE-13 | O'rta | Savatdagi "Jami (soliq bilan)" — oylik narxlar yig'indisi, lekin to'lov = oylik × davr. Foydalanuvchi kutilmagan summani ko'radi | ✅ "soliq bilan" o'rniga "Tanlangan muddat uchun to'liq summa" |
| FE-14 | O'rta | Kupon tugmasi faqat `alert()` (`Cart/index.jsx:922`) | `POST /orders/coupons/validate/`, checkout'da `coupon` yuborish |
| FE-15 | O'rta | 6 ta sahifa mock (§2) | ✅ Sprint 1 da ulandi |
| FE-16 | O'rta | Tarif sahifasi OS ro'yxati yuklanganda qayta so'rov yuboradi (`operatingSystems` dependency, `order/index.jsx:185`) va tanlangan planni qayta tiklaydi | OS tanlashni alohida effektga ajratish |
| FE-17 | O'rta | `views/auth/ConfirmationPage.jsx` ishlatilmaydi va mavjud bo'lmagan `/api/confirm` ni chaqiradi; `App.jsx:168-171` da "Powered by FOSSBilling" | ✅ O'chirildi; tasdiqlash sahifasi i18n bilan |
| FE-18 | Past | Parol tiklangach avto-login faqat `localStorage.reset-email` bor brauzerda ishlaydi (`SignIn.jsx:331`, `Resetpassword.jsx:108`) | Tiklangach login sahifasiga yo'naltirish |
| FE-19 | Past | Har sahifa yuklanganda "Profil yuklandi" toast chiqadi (`navbar/index.jsx:45`) | Muvaffaqiyat toastini olib tashlash |
| FE-20 | Past | `resize` listener har marshrut o'zgarishida qo'shiladi, olib tashlanmaydi (`layouts/admin/index.jsx:17`) | ✅ Cleanup bilan bitta effekt |
| FE-21 | Past | "Meni eslab qol" hech narsa qilmaydi; telefon placeholder 10 raqam, `maxLength` 9 (`SignIn.jsx:717`) | ✅ O'chiq bo'lsa token `sessionStorage`da (tab yopilganda sessiya tugaydi) |
| FE-22 | Past | i18n to'liq emas: SignIn, Cart `window.confirm`, Invoices ingliz/o'zbek aralash; `OrderServiceDetail` sanani `en-US` da formatlaydi | ✅ Barcha matnlar `t()`; `npm run i18n:check` |
| FE-23 | Past | Shablon qoldiqlari va ishlatilmaydigan kutubxonalar: RTL layout, marketplace/NFT, tables, `zustand` store, `react-input-mask`, `@emailjs/browser`, `@react-oauth/google`, `i18next-http-backend`; build'da 44 ta ESLint ogohlantirishi | ✅ 77 fayl, 18 paket o'chirildi; build 0 ogohlantirish |
| FE-24 | Past | `<style jsx>` (Next.js sintaksisi) CRA'da ishlamaydi (`OrderService.jsx:357`) | ✅ Tailwind klasslari |

### 4.3 Backend: hali qilinishi kerak bo'lgan qismlar (BE)

| ID | Ustuvorlik | Ish | Izoh |
|---|---|---|---|
| BE-01 | **Kritik** | Payme Merchant API (JSON-RPC: Check/Create/Perform/Cancel/CheckTransaction/GetStatement) va Click (Prepare/Complete) callback'lari | **Kechiktirildi (portfolio).** `PAYMENT_DEMO_MODE=true` da Click/Payme `/demo-pay` simulyatsiyasiga yo'naltiriladi (`billing/demo.py`); tasdiqlash haqiqiy callback ishlatadigan `mark_invoice_paid_externally` / `confirm_pending_deposit` orqali o'tadi. Shuning uchun haqiqiy integratsiyada faqat callback view'lar qo'shiladi. Merchant hisob, test kabinet va sertifikatsiya kerak |
| BE-02 | **Kritik** | Provisioning: to'lovdan keyin hosting akkaunt / VPS ni avtomatik yaratish (ISPmanager/cPanel/Proxmox/VMware API) | Hozir to'langach xizmat faqat bazada `active` bo'ladi — admin qo'lda yaratadi |
| BE-03 | Yuqori | Fiskal chek (OFD) va elektron hisob-faktura talablari | Buxgalteriya/yurist bilan aniqlash; Click/Payme fiskalizatsiya imkoniyatlari |
| BE-04 | Yuqori | Uzaytirish: muddatidan 7/3/1 kun oldin invoys + email eslatma, `invoice_option=auto` bo'lsa balansdan avtomatik yechish, to'lanmasa `suspended` | Hozir faqat `process_service_lifecycle` (muddati o'tsa `expired`) |
| BE-05 | Yuqori | Asinxron vazifalar (Celery/RQ + Redis): email, provisioning, uzaytirish | ✅ Oddiy variant: `apps/core/tasks.run_in_background` (commit'dan keyin, thread pool; `BACKGROUND_TASKS=sync` testlarda). Provisioning/uzaytirish uchun Celery + Redis keyinroq |
| BE-06 | O'rta | Domen ro'yxatdan o'tkazish (.uz — cctld.uz registratori orqali) va domen mavjudligini tekshirish | Hozir domen faqat matn sifatida saqlanadi |
| BE-07 | O'rta | PDF hisob-faktura va akt-sverka (yuridik shaxslar uchun) | Invoices sahifasidagi "Yuklab olish" |
| BE-08 | O'rta | Email o'zgartirish (tasdiq bilan), 2FA, faol sessiyalar ro'yxati | Hozir email profilda read-only |
| BE-09 | O'rta | Xodimlar rollari (support, moliya), audit log, admin harakatlari jurnali | Hozir Django admin + superuser |
| BE-10 | O'rta | Monitoring: Sentry, strukturali loglar, PostgreSQL zaxira nusxasi va tiklash sinovi | |
| BE-11 | Past | Valyuta: `user.currency` bor, lekin narxlar faqat UZS | Biznes qarori kerak |
| BE-12 | O'rta | QQS (12%) hisobi — hozir narxlar soliq ichida deb hisoblanadi | Buxgalteriya bilan kelishish |

### 4.4 Infratuzilma va jarayon

- **CRA (react-scripts 5) eskirgan**, React 19 bilan rasmiy qo'llab-quvvatlanmaydi → Vite'ga ko'chirish (1–2 kun).
- Frontendda **birorta test yo'q**, CI/CD yo'q, `README.md` bitta qator, `package.json` nomi shablondan (`horizon-ui-tailwind-react`).
- Tavsiya: GitHub Actions — `npm run build` + ESLint (ogohlantirishlarni xato deb), backend `manage.py test`, Docker image build.
- Muhitlar: `dev` (lokal) → `staging` (`api-test`) → `prod`; har biri alohida `.env` va baza.

---

## 5. QA: test strategiyasi

**Avtomatlashtirilgan (backend, 27 test — hammasi o'tadi):** `backend/tests/`
- Auth: frontend aynan yuboradigan payload bilan ro'yxat, yuridik shaxs, xato formati, begona viloyat/tuman,
  takroriy email, zaif parol, eskirgan token bilan ochiq endpointlar, email tasdiqlash, parol tiklash (bir martalik
  token, email oshkor qilinmasligi), parol o'zgartirish, logout → refresh bekor, noto'g'ri login.
- Do'kon: katalog shakli va narx hisoblash, narxni soxtalashtirish, noto'g'ri domen, VPS OS majburiyligi va Windows
  litsenziya narxi, colocation addon'ni nom bo'yicha almashtirish, begona savatga kirish, slash'siz URL.
- Buyurtma/to'lov: eski frontend oqimi (order → order-service → clear), begona buyurtmaga xizmat qo'shish,
  checkout + kupon, balans yetarli emas (402), balansni to'ldirish va to'lash, ikki marta to'lash (409), faol
  xizmatni bekor qilish (409), oxirgi xizmat bekor → buyurtma va invoys bekor, bo'sh savat, sozlanmagan provayder
  (503), noto'g'ri kupon → tranzaksiya qaytariladi (savat saqlanadi).
- Support: tiket yaratish/javob/yopish, yopiqqa javob (409), begona tiket (404), ochiq bilimlar bazasi qidiruvi.

**Qo'lda test (frontend backendga ulangach) — qabul qilish ro'yxati:**
1. Ro'yxatdan o'tish: jismoniy va yuridik shaxs; bo'sh/xato maydonlar xabar beradi (FE-01 tuzatilgach).
2. Email tasdiqlash havolasi ishlaydi; qayta yuborish.
3. Parolni unutdim → email → yangi parol → kirish.
4. 15+ daqiqa kutib, sahifalar ishlashda davom etadi (token refresh, FE-10).
5. Uch tilda katalog (`uz`, `ru`, `en`).
6. Har bir xizmat turi (hosting/VPS/colocation) savatga qo'shiladi, tahrirlanadi, o'chiriladi.
7. Checkout → buyurtma, invoys paydo bo'ladi, savat bo'sh.
8. Balansdan to'lov → xizmat `active`, yangilanish sanasi to'g'ri.
9. Kutilayotgan xizmatni bekor qilish; faolni bekor qilib bo'lmaydi.
10. Ikki xil foydalanuvchi bir-birining buyurtmasini URL orqali ocha olmaydi.
11. Mobil (375px) va qorong'i rejimda asosiy sahifalar.

**Keyingi bosqich:** Playwright E2E (yuqoridagi 1–10), frontend unit testlari (Vitest + Testing Library),
yuklama testi (k6) checkout va katalog uchun, pentest production'dan oldin.

---

## 6. Arxitektura qarorlari (backend)

- **Monolit Django** — jamoa kichik, domen bir-biriga bog'liq; mikroservislar hozircha ortiqcha murakkablik.
- **Narxni muzlatish** — `OrderService` buyurtma paytidagi narx va tarif nomini saqlaydi; keyin narx o'zgarsa
  eski buyurtmalar o'zgarmaydi.
- **Tranzaksiya jurnali o'zgarmas** — admin panelda `Transaction` ni tahrirlash/o'chirish taqiqlangan; tuzatish faqat
  yangi yozuv bilan.
- **Eski endpointlar saqlangan** — frontendni bosqichma-bosqich ko'chirish mumkin; yangi `/orders/checkout/`
  tavsiya etiladi, eski oqim to'liq ishlaydi va testlangan.

---

## 7. Yo'l xaritasi (taxminiy baholar)

| Sprint | Davomiylik | Maqsad | Ishlar |
|---|---|---|---|
| **0** | 1 hafta | Frontend yangi backendda ishlaydi | Yagona API klient + refresh (FE-04, FE-10), FE-01, FE-02, FE-03 (checkout), FE-05, FE-06, FE-07; backendni staging'ga joylash |
| **1** | 2 hafta | Mock sahifalar jonli | Dashboard, Invoices (balansdan to'lash), Payments, Support tiketlari, E'lonlar, Bilimlar bazasi (FE-15); kupon (FE-14); i18n tozalash (FE-22) |
| **2** | 2–3 hafta | Onlayn to'lov | Payme + Click callback'lari (BE-01), fiskal chek (BE-03), balansni onlayn to'ldirish, asinxron email (BE-05) |
| **3** | 3–4 hafta | Avtomatlashtirish | Provisioning (BE-02), uzaytirish va eslatmalar (BE-04), domen (BE-06), PDF invoys (BE-07) |
| **4** | 2 hafta | Mustahkamlash | Vite'ga ko'chish, shablon qoldiqlarini o'chirish (FE-23), E2E testlar, CI/CD, monitoring va backup (BE-10), pentest, SEC-02/SEC-05 |

Kritik yo'l: **Sprint 0 → Sprint 2 (to'lov)**. To'lov integratsiyasi uchun merchant hisoblarni hozirdan
rasmiylashtirishni boshlash kerak (provayder tomonda bir necha hafta olishi mumkin).

---

## 8. Biznes uchun ochiq savollar

1. Narxlar QQS bilan yoki QQSsiz? Yuridik shaxslarga e-faktura kerakmi?
2. Qaysi to'lov tizimlari birinchi navbatda: Payme, Click, Uzum, bank o'tkazmasi?
3. Hosting/VPS qaysi panel yoki virtualizatsiya platformasida (provisioning integratsiyasi uchun)?
4. Email tasdiqlanmagan foydalanuvchi buyurtma bera oladimi? (`REQUIRE_VERIFIED_EMAIL_FOR_ORDERS`)
5. Xizmat to'lanmasa necha kundan keyin to'xtatiladi va qachon o'chiriladi?
6. Pasport ma'lumotlari majburiymi yoki faqat yuridik zarurat bo'lganda so'raladimi? (Kamroq ma'lumot — kamroq xavf.)
7. Production serverlar O'zbekiston hududidami? (SEC-05)
