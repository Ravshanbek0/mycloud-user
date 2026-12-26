# Bepul joylashtirish: Render + Neon + Vercel

Portfolio uchun to'liq bepul variant:

| Qism | Qayerda | Nima uchun |
|---|---|---|
| Backend (Django) | Render, Free web service | `render.yaml` tayyor |
| Baza (PostgreSQL) | Neon, Free | Render'ning bepul bazasi 30 kunda o'chiriladi, Neon'niki muddatsiz |
| Kabinet (React) | Vercel | `vercel.json` tayyor |
| Landing (Vite) | Vercel | `vercel.json` tayyor |
| Uyg'oq saqlash | UptimeRobot (yoki shunga o'xshash), Free | Render 15 daqiqa so'rovsiz qolsa uxlaydi |

Bepul tariflarning shartlari vaqt o'tib o'zgarishi mumkin. Joylashtirishdan oldin Render va Neon narx sahifalarini tekshiring.

## 1. Neon: baza

1. <https://neon.com> saytida ro'yxatdan o'ting va yangi loyiha oching. Region uchun **AWS Europe (Frankfurt)** ni tanlang, chunki Render ham Frankfurt'da turadi.
2. **Connect** oynasidan connection string'ni oling: `postgresql://…@ep-….neon.tech/neondb?sslmode=require`. Connection pooling o'chiq bo'lsin (Direct connection).
3. Bu satr maxfiy. Uni hech qayerga commit qilmang, faqat Render'ga kiriting.

## 2. Render: backend

1. Kodni GitHub'ga push qiling (`render.yaml` repo ildizida turadi).
2. Render Dashboard'da **New → Blueprint** ni tanlang, repozitoriyni ulang. Render `mycloud-api` servisini taklif qiladi.
3. So'ralgan o'zgaruvchilarni kiriting:

   | O'zgaruvchi | Qiymat |
   |---|---|
   | `DATABASE_URL` | Neon connection string |
   | `FRONTEND_URL` | Kabinet manzili, masalan `https://mycloud-cabinet.vercel.app` |
   | `CORS_ALLOWED_ORIGINS` | Kabinet va landing, vergul bilan, oxirida `/` siz: `https://mycloud-cabinet.vercel.app,https://mycloud.vercel.app` |
   | `DEMO_USER_PASSWORD` | Landingda ko'rsatiladigan demo parol bilan bir xil |

   `DJANGO_SECRET_KEY` avtomatik yaratiladi, qolganlari `render.yaml` da yozilgan.
4. **Apply** tugmasini bosing. Build (`build.sh`) quyidagilarni bajaradi: paketlarni o'rnatadi, `collectstatic` va `migrate` ni ishga tushiradi, katalogni (`seed_demo`) va demo akkauntni (`seed_demo_user`) yaratadi.
5. Tekshirish: `https://<servis>.onrender.com/health/` sahifasi `{"status": "ok", …}` qaytarishi kerak. API hujjati: `/api/docs/`.

Admin panel uchun superuser bepul tarifda shell'siz yaratiladi. Buning uchun lokal kompyuterda `DATABASE_URL` ni Neon'ga qaratib buyruqni ishga tushiring:

```powershell
$env:DATABASE_URL = "<Neon connection string>"; .venv\Scripts\python.exe manage.py createsuperuser
```

## 3. Vercel: kabinet va landing

**Kabinet**: repo ildizi, Create React App.

| O'zgaruvchi | Qiymat |
|---|---|
| `REACT_APP_API_URL` | `https://<servis>.onrender.com/` |
| `REACT_APP_DEMO_EMAIL`, `REACT_APP_DEMO_PASSWORD` | Demo akkaunt ma'lumotlari ("Demo bilan kirish" tugmasi uchun) |

**Landing**: `mycloud-main` repozitoriysi, Vite.

| O'zgaruvchi | Qiymat |
|---|---|
| `VITE_API_URL` | `https://<servis>.onrender.com` |
| `VITE_CABINET_URL` | Kabinet manzili |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | Demo akkaunt ma'lumotlari |

Vercel manzillari aniq bo'lgach, Render'dagi `FRONTEND_URL` va `CORS_ALLOWED_ORIGINS` ni ularga moslang (Render qayta deploy qiladi).

## 4. UptimeRobot: uxlab qolmasin

1. <https://uptimerobot.com> saytida yangi **HTTP(s)** monitor qo'shing:
   - URL: `https://<servis>.onrender.com/health/`
   - interval: **5 daqiqa**.
2. Natijada:
   - Render uxlamaydi. Bitta servis oyiga ~744 soat ishlaydi, bu oylik 750 bepul soat ichiga sig'adi. **Shu workspace'da boshqa bepul web servis ishlamasin.**
   - Kunlik vazifalar ishlaydi: kunning birinchi health so'rovi demo akkauntni asl holatiga qaytaradi va `process_service_lifecycle` ni (uzaytirish hisoblari, avto-uzaytirish, muddati tugaganlar) ishga tushiradi. Oxirgi natijani admin paneldagi **Daily job runs** bo'limida ko'rish mumkin.
   - Neon esa uxlay oladi. Health so'rovi bazaga kuniga faqat bir marta tegadi, shuning uchun Neon 5 daqiqa bo'sh tursa to'xtaydi va oylik 100 CU-soat limiti tejaladi. Faqat haqiqiy foydalanuvchi kirganda uyg'onadi (birinchi so'rov ~1 soniya sekinroq bo'ladi).

## Bilish kerak bo'lgan cheklovlar

- **Yuklangan fayllar (avatar) saqlanmaydi.** Render Free diski vaqtinchalik, har deploy yoki qayta ishga tushishda o'chadi. Doimiy saqlash uchun S3 yoki Cloudinary kabi xizmat kerak.
- **Email yuborilmaydi.** `EMAIL_BACKEND` console'ga sozlangan, xatlar Render loglarida ko'rinadi. Haqiqiy SMTP uchun `EMAIL_*` o'zgaruvchilarini kiriting.
- **To'lovlar demo rejimda** (`PAYMENT_DEMO_MODE=true`): haqiqiy pul harakati yo'q.
- **Neon'da bitta baza va 1 GB joy bor.** Portfolio uchun yetarli. Bepul tarifda zaxira nusxa (backup) yo'q.
- Har deploy'da demo akkaunt asl holatiga qaytadi. Boshqa foydalanuvchilar ma'lumoti saqlanadi.

## Lokal tekshirish (production rejimi)

```powershell
$env:DJANGO_DEBUG="false"; $env:DJANGO_SECRET_KEY="local-test-secret"; $env:DATABASE_URL="<Neon yoki boshqa postgres>"; .venv\Scripts\python.exe manage.py check --deploy
```
