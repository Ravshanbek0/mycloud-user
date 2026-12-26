# MyCloud Backend (Django REST API)

Mijoz kabineti (hosting, VPS, colocation) uchun REST API. URL'lar mavjud React frontend kutgan
yo'llarga **aynan mos** qilib yozilgan — frontendda faqat `REACT_APP_API_URL` ni o'zgartirish kifoya
(qattiq yozilgan URL'lar bundan mustasno, `docs/AUDIT.md` → FE-04).

**Stack:** Python 3.12 · Django 5.2 LTS · DRF · SimpleJWT (rotatsiya + blacklist) · django-modeltranslation
(uz/ru/en) · drf-spectacular (Swagger) · PostgreSQL (prod) / SQLite (dev) · Gunicorn + WhiteNoise · Docker.

## Tez ishga tushirish (lokal)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env          # DJANGO_SECRET_KEY ni o'zgartiring
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_demo          # demo katalog, viloyat/tumanlar, kupon WELCOME10
.venv\Scripts\python manage.py createsuperuser
.venv\Scripts\python manage.py runserver
```

- Swagger: http://127.0.0.1:8000/api/docs/
- Admin panel: http://127.0.0.1:8000/admin/
- Health: http://127.0.0.1:8000/health/

Frontendni ulash: loyiha ildizidagi `.env.development` allaqachon `http://127.0.0.1:8000/` ga qaraydi,
shuning uchun backend ishlab turganda ildizda `npm start` kifoya. Barcha so'rovlar
`src/service/api.js` orqali o'tadi (token yangilash, til prefiksi, xato matni).
Production manzili `.env` (yoki `.env.production`) dagi `REACT_APP_API_URL` dan olinadi.

Docker bilan (PostgreSQL): `docker compose up --build`

### Demo to'lov rejimi (portfolio)

Haqiqiy Click/Payme integratsiyasi uchun merchant hisob kerak. Shuning uchun `PAYMENT_DEMO_MODE=true` da
to'lovning oxirgi qadami simulyatsiya qilinadi:

1. Hisob-faktura to'lovi yoki balansni to'ldirishda Click/Payme tanlanadi.
2. Backend `redirect_url` sifatida `{FRONTEND_URL}/demo-pay?session=…` qaytaradi. Sessiya `django.core.signing` bilan imzolangan, 30 daqiqa amal qiladi va foydalanuvchiga bog'langan.
3. Demo sahifada "To'lash" yoki "Bekor qilish" bosiladi. Tasdiqlash haqiqiy callback ishlatadigan servislar orqali o'tadi (`mark_invoice_paid_externally`, `confirm_pending_deposit`): hisob-faktura `paid`, xizmatlar `active` bo'ladi.
4. Foydalanuvchi `?payment=paid|cancelled` bilan kabinetga qaytadi.

Production'da `PAYMENT_DEMO_MODE=false` bo'lishi shart. U holda demo endpointlar 404 qaytaradi, Click/Payme esa
provayder sozlamalarini talab qiladi (sozlanmasa 503).

### Fon vazifalari

Email (tasdiqlash, parolni tiklash) so'rovni kutdirmaydi. U tranzaksiya commit bo'lgach fon oqimida yuboriladi
(`apps/core/tasks.run_in_background`).

- `BACKGROUND_TASKS=thread` — standart rejim.
- `BACKGROUND_TASKS=sync` — vazifa shu joyda bajariladi; `manage.py test` da avtomatik yoqiladi.

Provisioning va uzaytirish uchun keyinroq Celery + Redis kerak bo'ladi.

## Testlar

```powershell
.venv\Scripts\python manage.py test tests
```

27 ta avtomatik test: ro'yxatdan o'tish (frontend aynan yuboradigan payload bilan), email tasdiqlash,
parol tiklash, logout/blacklist, profil, til prefikslari, narxni soxtalashtirishdan himoya, boshqa
foydalanuvchi resurslariga kirish (IDOR), eski va yangi checkout oqimlari, kupon, balansdan to'lov,
ikki marta to'lash, bekor qilish, support tiketlari.

## Arxitektura

```
config/            settings (env orqali), urls (i18n_patterns: uz prefiksiz, /ru/, /en/)
apps/core/         yagona xato formati, paginatsiya, opt_slash, seed_demo
apps/accounts/     User (email login), jismoniy/yuridik profil, JWT, email tasdiqlash, parol
apps/geo/          Country → Region → District
apps/catalog/      Service → Tariff(kind) → Plan(period, discount), OS, colocation addon, pricing.py
apps/cart/         Cart, CartItem (narx serverda hisoblanadi)
apps/orders/       Order, OrderService, Coupon, services.py (checkout, cancel, activate)
apps/billing/      Invoice, Transaction, services.py (balans, to'lov), providers.py (Click/Payme redirect)
apps/support/      Ticket, TicketMessage, Department, Announcement, Knowledge base
```

Asosiy tamoyillar:

- **Narxga mijozdan ishonilmaydi.** `configs.plan_details` e'tiborsiz qoldiriladi; narx `catalog/pricing.py`
  orqali `Plan` + OS litsenziya + qo'shimchalardan hisoblanadi. Buyurtmada narx "muzlatiladi".
- **Pul amallari atomik.** Balans o'zgarishi faqat `billing/services.py` orqali, `select_for_update` bilan;
  har bir harakat `Transaction` (o'zgartirib bo'lmaydigan audit izi) sifatida yoziladi.
- **Egalik tekshiruvi.** Har bir queryset `user=request.user` bilan cheklangan; begona resurs → 404.
- **Yagona xato formati:** `{detail, message, errors:[{field, message}], fields}` — frontend o'qiydigan
  barcha kalitlar mavjud.
- **Ochiq endpointlar** (katalog, geo, register, reset) eskirgan token yuborilsa ham 401 bermaydi.

## Endpointlar (frontend ↔ backend)

| Endpoint | Metod | Frontend sahifa | Izoh |
|---|---|---|---|
| `/auth/token/` | POST | SignIn | `{email,password}` → `{access,refresh}` |
| `/auth/token-refresh/` | POST | Navbar, Profile | refresh rotatsiya qilinadi |
| `/auth/logout/` | POST | — (yangi) | refresh → blacklist |
| `/auth/send-reset-password-email/` | POST | SignIn | email borligini oshkor qilmaydi |
| `/auth/reset-password/?uid=&token=` | POST | Resetpassword | `{new_password}` |
| `/auth/change-password/` | POST | SignIn | `{current_password,new_password,repeat_password}` |
| `/users/register/` | POST | SignIn | `individual_data` / `legal_entity_data` |
| `/users/verify-email` | POST | App (ConfirmationPage) | `{uid,token}` |
| `/users/resend-verification` | POST | App | `{email}` |
| `/users/user-profile/` | GET, PATCH | Profile, Navbar | nuqtali kalitlar (`individual.x`) ham qabul qilinadi |
| `/users/user-balance/` | GET | Profile | `{balance,currency}` |
| `/common/geolocation/countries` | GET | SignIn, Profile | |
| `/common/geolocation/countries/{id}/regions` | GET | — (yangi, tavsiya) | to'g'ri kaskad |
| `/common/geolocation/regions/{id}` | GET | — (yangi, tavsiya) | viloyat + tumanlar |
| `/common/geolocation/city_with_districts/{id}` | GET | SignIn, Profile | eski, moslik uchun |
| `/user-side-services/services-with-tariff-names/` | GET | Order | |
| `/user-side-services/tariff-with-plans-by-tariff-name/{name}/` | GET | Order | |
| `/user-side-services/operating-systems/` | GET | Order, Cart | |
| `/user-side-services/active-colocation-addons/` | GET | Order, Cart | |
| `/shopping-cart/auth-user-cart/` | GET | Cart | avtomatik yaratiladi + jami summa |
| `/shopping-cart/auth-user-cart/create/` | POST | Cart | idempotent |
| `/shopping-cart/auth-user-cart/clear` | POST | Cart | |
| `/shopping-cart-item/auth-user-cart-items/list/` | GET | Cart | |
| `/shopping-cart-item/auth-user-cart-item/create/` | POST | Order | `cart` maydoni e'tiborsiz |
| `/shopping-cart-item/auth-user-cart-item/{id}/update/` | PATCH | Cart | |
| `/shopping-cart-item/auth-user-cart-item/{id}/delete/` | DELETE | Cart | |
| `/orders/checkout/` | POST | — (yangi, **tavsiya**) | savat → buyurtma + invoys, atomik |
| `/orders/coupons/validate/` | POST | — (yangi) | Cart'dagi kupon maydoni uchun |
| `/orders/auth-user-order/create/` | POST | Cart | eski oqim |
| `/orders/auth-user-orders/list/` | GET | OrdersPage | |
| `/orders/auth-user-order/with-order-services/{id}` | GET | OrdersPage | |
| `/orders/auth-user-order/{id}/cancel/` | POST | — (yangi) | |
| `/order-services/auth-user-order-service/create/` | POST | Cart | eski oqim |
| `/order-services/auth-user-order-service/list` | GET | OrderService | `?status=` filtr |
| `/order-services/auth-user-order-service/{id}` | GET | OrderServiceDetail | |
| `/order-services/auth-user-order-service/{id}/cancel/` | POST | OrdersPage | faqat `pending` |
| `/billing/invoices/` | GET | Invoices | `?status=unpaid\|paid` |
| `/billing/invoices/{id}/pay/` | POST | Invoices | `{method: balance\|click\|payme\|bank_transaction}` |
| `/billing/transactions/` | GET | Payments | `?type=incoming\|outgoing` |
| `/billing/summary/` | GET | Payments, Invoices | balans, jami kirim/chiqim (faqat balansni o'zgartirgan `completed`), `payment_demo` |
| `/billing/top-up/` | POST | Payments | `{amount, method: click\|payme}` → `{redirect_url}`; `pending` DEPOSIT yaratadi, provayder sozlanmasa 503 |
| `/billing/demo/checkout/` | GET | DemoPay | `?session=…` → summa, maqsad, hujjat raqami (faqat demo rejimda) |
| `/billing/demo/checkout/confirm/` | POST | DemoPay | `{session, outcome: success\|cancel}` → `{status: paid\|cancelled, return_path}` |
| `/dashboard/summary/` | GET | Dashboard | |
| `/support/departments/`, `/support/tickets/…` | GET, POST | Support | yaratish, javob (`/messages/`), yopish (`/close/`) |
| `/support/announcements/`, `/support/knowledge/…` | GET | Announcements, Knowledge | ochiq |

Til: `/ru/...` yoki `/en/...` prefiksi bilan har qanday endpoint tarjima qilingan ma'lumot qaytaradi.

## Operatsion buyruqlar

| Buyruq | Vazifasi |
|---|---|
| `manage.py seed_demo` | Demo ma'lumotlar (idempotent) |
| `manage.py topup_balance EMAIL SUMMA` | Balansni to'ldirish (bank o'tkazmasi / test) |
| Admin → Transactions → "Tanlangan depozitlarni tasdiqlash" | `pending` onlayn to'ldirishni qo'lda tasdiqlash (callback'lar tayyor bo'lguncha) |
| `manage.py seed_demo_user` | Portfolio demo akkauntini yaratish / asl holatiga qaytarish |
| `manage.py process_service_lifecycle` | Uzaytirish hisoblari (7 kun oldin), avto-uzaytirish, muddati o'tganlarni `expired` qilish (kuniga 1 marta: cron yoki `DAILY_JOBS_VIA_HEALTH=true`) |

Admin panelda: hisob-fakturani "Bank o'tkazmasi orqali to'langan" deb belgilash (xizmatlar avtomatik
faollashadi), tiketlarga javob yozish, katalog/narxlarni boshqarish.

## Joylashtirish

Bepul variant (Render + Neon + Vercel + UptimeRobot): [`DEPLOY.md`](DEPLOY.md). Docker: `Dockerfile`.

## Hali qilinmagan (batafsil: `docs/AUDIT.md`)

Haqiqiy Click/Payme callback API (hozir demo rejim), fiskal chek, server/hosting provisioning
avtomatikasi, uzaytirish hisob-fakturalari, Celery navbati (provisioning uchun), PDF invoys, 2FA.
