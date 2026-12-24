#!/usr/bin/env node
/**
 * i18n tekshiruvi: kodda ishlatilgan har bir t("kalit") uchala tarjima faylida bormi?
 *
 *   npm run i18n:check
 *
 * - Statik kalitlar `t("...")` / `t('...')` dan yig'iladi; ichma-ich kalitlar ("a.b") qo'llab-quvvatlanadi.
 * - Dinamik kalitlar (`t(\`pay_method.${m}\`)`) statik topilmaydi — ular DYNAMIC_KEYS ro'yxatida.
 * - Yetishmagan kalit bo'lsa 1 kod bilan chiqadi (CI uchun).
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const LANGS = ["uz", "ru", "en"];

const DYNAMIC_KEYS = [
  ...["balance", "click", "payme", "bank_transaction"].map((m) => `pay_method.${m}`),
  ...["paid", "unpaid", "cancelled"].map((s) => `invoices_page.status_${s}`),
  ...["unpaid", "paid"].flatMap((s) => [`invoices_page.empty_${s}_title`, `invoices_page.empty_${s}_text`]),
  ...["open", "answered", "pending", "closed"].map((s) => `support_page.status.${s}`),
  "payments_page.incoming",
  "payments_page.outgoing",
  ...["pending", "paid", "cancelled"].map((s) => `orders.status_${s}`),
  ...["click", "payme", "balance", "bank_transaction"].flatMap((m) => [`pay_by_${m}`, `cart_page.method_${m}`]),
  ...["manual", "auto"].map((o) => `service_detail.invoice_${o}`),
  // bildirishnomalar: server "kind" yuboradi, matn NotificationBell.jsx da yig'iladi
  ...["invoice_paid", "balance_topped_up", "service_renewed", "renewal_invoice", "auto_renew_failed",
    "service_expiring", "service_expired", "ticket_reply"].flatMap((k) => [`notify.kind.${k}.title`, `notify.kind.${k}.body`]),
  ...["hosting", "vps", "vds", "colocation", "other", "unknown"].map((k) => `overview_type.${k}`),
  // sidebar guruhlari va bandlari (navigation.js da satr sifatida)
  ...["overview", "orders", "billing", "help", "account"].map((g) => `nav.group_${g}`),
  "dashboard", "services", "order", "cart", "my_orders", "invoices", "payments", "support_help", "announcements", "knowledge", "profile",
  // xizmat va tranzaksiya holatlari: t(service.status), t(payment.status)
  "pending", "active", "suspended", "expired", "canceled", "completed", "failed",
];

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "localization" ? [] : walk(full);
    return /\.(js|jsx)$/.test(e.name) ? [full] : [];
  });

const used = new Map();
const pattern = /\bt\(\s*(["'])((?:(?!\1).)+?)\1/g;
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(pattern)) {
    if (!used.has(m[2])) used.set(m[2], path.relative(ROOT, file));
  }
}
DYNAMIC_KEYS.forEach((k) => used.has(k) || used.set(k, "(dinamik)"));

const lookup = (obj, key) => {
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  return key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), obj);
};

let missingTotal = 0;
for (const lang of LANGS) {
  const dict = JSON.parse(fs.readFileSync(path.join(SRC, "localization", `${lang}.json`), "utf8"));
  const missing = [...used.keys()].filter((k) => {
    const v = lookup(dict, k);
    // i18next count bilan `${key}_one` / `${key}_other` ishlatadi
    return typeof v !== "string" && lookup(dict, `${k}_other`) === undefined;
  });
  missingTotal += missing.length;
  console.log(`${lang}: ${used.size} ta kalit, yetishmaydi: ${missing.length}`);
  missing.sort().forEach((k) => console.log(`   ${k}   ← ${used.get(k)}`));
}
process.exit(missingTotal ? 1 : 0);
