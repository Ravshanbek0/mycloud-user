#!/usr/bin/env bash
# Render build bosqichi (render.yaml -> buildCommand). Bepul tarifda shell va pre-deploy yo'q,
# shuning uchun migratsiya va demo ma'lumotlar shu yerda — har deploy'da (hammasi idempotent).
set -o errexit -o pipefail

pip install --upgrade pip
pip install -r requirements.txt

python manage.py collectstatic --noinput
python manage.py migrate --noinput

# Katalog, hududlar, bo'limlar (bor bo'lsa yangilanadi). SEED_CATALOG=false — admin'da qo'lda boshqarilsa.
if [ "${SEED_CATALOG:-true}" = "true" ]; then
  python manage.py seed_demo
fi
# Portfolio demo akkaunti: parol, balans va ko'rgazma xizmati asl holatiga qaytariladi
python manage.py seed_demo_user
