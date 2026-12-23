"""
Konfiguratsiyani tekshirish va narxni server tomonda hisoblash.

MUHIM: frontend savatga `configs.plan_details` (narx) ni o'zi yuboradi. Unga hech qachon
ishonilmaydi — narx har doim shu modul orqali `Plan` va qo'shimchalardan qayta hisoblanadi.
"""
import re
from dataclasses import dataclass, field
from decimal import Decimal

from django.db.models import Q
from rest_framework.exceptions import ValidationError

from .models import ColocationAddon, OperatingSystem, Plan, Tariff

DOMAIN_RE = re.compile(r"^(?=.{4,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,24}$")

# Mijoz tomondan kelgan, lekin server qayta hisoblaydigan "ko'rsatish uchun" kalitlar
DISPLAY_KEYS = {"plan_details", "tariff_name", "period_months", "monthly_total", "total_price"}

VDS_LIMITS = {
    "vcpu": (1, 64),
    "vram_gb": (1, 512),
    "vssd_gb": (10, 4096),
    "ips": (1, 16),
    "internet_mbs": (10, 10000),
    "tasix_mbs": (10, 10000),
}


@dataclass
class PricedConfig:
    kind: str
    config: dict  # OrderService.config ga yoziladigan toza konfiguratsiya
    monthly_price: Decimal
    extras: list = field(default_factory=list)  # [{"name":..., "monthly_price":...}]

    def total(self, period_months: int) -> Decimal:
        return (self.monthly_price * period_months).quantize(Decimal("0.01"))


def _resolve_os(raw):
    os_id = raw.get("os") or raw.get("os_id") or raw.get("vps_os")
    if isinstance(os_id, dict):  # frontend butun obyektni yuboradi: {"id": 3, "name": ...}
        os_id = os_id.get("id")
    if not os_id:
        return None
    try:
        return OperatingSystem.objects.get(pk=int(os_id), is_active=True)
    except (OperatingSystem.DoesNotExist, TypeError, ValueError):
        raise ValidationError({"configs": "Operatsion tizim topilmadi yoki faol emas."})


def _resolve_addons(raw):
    addons = []
    name = raw.get("addon")
    if name:  # Savatda tahrirlashda frontend addon *nomini* yuboradi — u ustun
        q = Q(name__iexact=name) | Q(name_uz__iexact=name) | Q(name_ru__iexact=name) | Q(name_en__iexact=name)
        found = ColocationAddon.objects.filter(q, is_active=True).first()
        if not found:
            raise ValidationError({"configs": f"Qo'shimcha xizmat topilmadi: {name}"})
        return [found]
    ids = raw.get("addons") or ([raw["addon_id"]] if raw.get("addon_id") else [])
    if ids:
        try:
            ids = [int(i) for i in ids]
        except (TypeError, ValueError):
            raise ValidationError({"configs": "Qo'shimcha xizmat id noto'g'ri."})
        addons = list(ColocationAddon.objects.filter(pk__in=ids, is_active=True))
        if len(addons) != len(set(ids)):
            raise ValidationError({"configs": "Ba'zi qo'shimcha xizmatlar topilmadi yoki faol emas."})
    return addons


def price_config(plan: Plan, raw: dict | None) -> PricedConfig:
    raw = {k: v for k, v in (raw or {}).items() if k not in DISPLAY_KEYS}
    tariff = plan.tariff
    kind = tariff.kind
    base = plan.discounted_monthly_price

    if kind == Tariff.Kind.HOSTING:
        domain = str(raw.get("domain", "")).strip().lower()
        if not DOMAIN_RE.match(domain):
            raise ValidationError({"configs": "Domen to'liq formatda bo'lishi kerak, masalan: example.uz"})
        return PricedConfig(kind, {"domain": domain}, base)

    if kind in (Tariff.Kind.VPS, Tariff.Kind.VDS):
        os_obj = _resolve_os(raw)
        if os_obj is None:
            raise ValidationError({"configs": "Operatsion tizimni tanlang."})
        extras, monthly = [], base
        if os_obj.monthly_price:
            extras.append({"name": str(os_obj), "monthly_price": str(os_obj.monthly_price)})
            monthly += os_obj.monthly_price
        config = {"os": os_obj.id, "os_name": str(os_obj)}
        if kind == Tariff.Kind.VDS:
            for key, (lo, hi) in VDS_LIMITS.items():
                value = raw.get(key, tariff.specs.get(key, lo))
                try:
                    value = int(value)
                except (TypeError, ValueError):
                    raise ValidationError({"configs": f"{key} butun son bo'lishi kerak."})
                if not lo <= value <= hi:
                    raise ValidationError({"configs": f"{key} {lo}..{hi} oralig'ida bo'lishi kerak."})
                config[key] = value
        return PricedConfig(kind, config, monthly, extras)

    if kind == Tariff.Kind.COLOCATION:
        addons = _resolve_addons(raw)
        monthly = base + sum((a.monthly_price for a in addons), Decimal("0"))
        extras = [{"name": a.name, "monthly_price": str(a.monthly_price)} for a in addons]
        return PricedConfig(kind, {"addons": [a.id for a in addons]}, monthly, extras)

    return PricedConfig(kind, {}, base)


def display_configs(plan: Plan, priced: PricedConfig) -> dict:
    """Joriy frontend savatda o'qiydigan `configs` shakli (orqaga moslik)."""
    out = {
        "tariff_name": plan.tariff.name,
        "period_months": plan.period_months,
        # Frontend buni "oylik narx" sifatida ko'rsatadi — qiymat serverda hisoblanadi
        "plan_details": str(priced.monthly_price),
    }
    c = priced.config
    if priced.kind == Tariff.Kind.HOSTING:
        out["domain"] = c["domain"]
    elif priced.kind in (Tariff.Kind.VPS, Tariff.Kind.VDS):
        # Frontend `configs.vds` kalitini ko'rsa os=0 deb qattiq yozadi, shuning uchun har doim "vps"
        out["vps"] = plan.tariff.name
        out["vps_os"] = {"id": c["os"], "name": c["os_name"]}
        out.update({k: v for k, v in c.items() if k in VDS_LIMITS})
    elif priced.kind == Tariff.Kind.COLOCATION:
        out["colocation"] = plan.tariff.name
        if c["addons"]:
            out["addon_id"] = c["addons"][0]
            out["addon"] = priced.extras[0]["name"]
    else:
        out["type"] = plan.tariff.name
    return out
