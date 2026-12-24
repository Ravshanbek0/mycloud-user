import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LuArrowLeft,
  LuCalendarCheck,
  LuCalendarClock,
  LuFileText,
  LuLifeBuoy,
  LuReceipt,
  LuRefreshCw,
  LuServerOff,
  LuWallet,
} from "react-icons/lu";
import { Alert, Button, Card, CardBody, CardHeader, ChoiceCard, cn, DetailRow, EmptyState, Modal, PageLoader, Skeleton, StatusBadge } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { serviceIcon } from "views/admin/services";
import { formatDate, formatMoney, getErrorMessage, orderApi } from "service/api";

const CONFIG_KEYS = ["hosting_config", "vps_config", "vds_config", "colocation_config"];

// Konfiguratsiyadagi texnik kalitlar uchun o'qiladigan nomlar (i18n kaliti yoki texnik nom)
const CONFIG_LABELS = {
  domain: { key: "domain" },
  os_name: { key: "service_detail.os" },
  vcpu: { text: "vCPU" },
  vram_gb: { text: "RAM, GB" },
  vssd_gb: { text: "SSD, GB" },
};
const HIDDEN_CONFIG = new Set(["os", "addons"]);

/** Backend `add_months` bilan bir xil: oy oxiridagi sanalar qisqa oyda oxirgi kunga tushadi. */
export const addMonths = (iso, months) => {
  const [y, m, d] = iso.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const Metric = ({ icon: Icon, label, value, hint, hintTone }) => (
  <div className="flex items-start gap-3">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      <Icon className="h-[18px] w-[18px]" />
    </span>
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="tabular mt-0.5 whitespace-nowrap font-semibold text-slate-900 dark:text-white">{value}</p>
      {hint && <p className={cn("text-xs", hintTone || "text-slate-500 dark:text-slate-400")}>{hint}</p>}
    </div>
  </div>
);

/** Kalit (switch) — avto-uzaytirish uchun. */
const Switch = ({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cn(
      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-slate-900",
      checked ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
    )}
  >
    <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow transition", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
  </button>
);

/** Muddat chizig'i: faollashtirilgan kundan tugash sanasigacha qancha qolgani. */
const TermProgress = ({ service }) => {
  const { t } = useTranslation();
  if (!service.activation_date || !service.renewal_date || service.days_left === null) return null;
  const start = new Date(service.activation_date).getTime();
  const end = new Date(service.renewal_date).getTime();
  const used = Math.min(100, Math.max(0, ((Date.now() - start) / Math.max(end - start, 1)) * 100));
  const left = service.days_left;
  const tone = left < 0 ? "bg-red-500" : left <= 7 ? "bg-amber-500" : "bg-brand-600";
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <span className="font-medium text-slate-900 dark:text-white">{t("renewal.term")}</span>
        <span className={cn("tabular text-xs font-medium", left < 0 ? "text-red-600 dark:text-red-400" : left <= 7 ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400")}>
          {left >= 0 ? t("services_page.days_left", { count: left }) : t("renewal.overdue_days", { count: -left })}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${used}%` }} />
      </div>
      <div className="tabular mt-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{formatDate(service.activation_date)}</span>
        <span>{formatDate(service.renewal_date)}</span>
      </div>
    </div>
  );
};

/** Uzaytirish oynasi: muddat tanlash, yangi tugash sanasi, to'lov usuli (balans yoki hisob-faktura). */
const RenewModal = ({ service, open, onClose, onDone }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { balance, refresh } = useShell();
  const [options, setOptions] = useState(null);
  const [months, setMonths] = useState(null);
  const [payNow, setPayNow] = useState(true);
  const [payTouched, setPayTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setOptions(null);
    setError(null);
    setPayTouched(false);
    orderApi
      .renewOptions(service.id)
      .then(({ data }) => {
        const list = data.options || [];
        setOptions(list);
        const same = list.find((o) => o.period_months === service.plan_detail?.period_months);
        setMonths((same || list[0])?.period_months ?? null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [open, service.id, service.plan_detail?.period_months]);

  const selected = options?.find((o) => o.period_months === months);
  const total = Number(selected?.total || 0);
  const enough = balance !== null && Number(balance) >= total;

  // Balans yetarli bo'lsa — balansdan, aks holda hisob-faktura (foydalanuvchi o'zi tanlamaguncha)
  useEffect(() => {
    if (!payTouched && selected) setPayNow(enough);
  }, [enough, payTouched, selected]);

  const today = todayIso();
  const base = service.renewal_date && service.renewal_date >= today ? service.renewal_date : today;
  const newEnd = months ? addMonths(base, months) : null;

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await orderApi.renew(service.id, months, payNow);
      refresh();
      if (payNow) onDone(t("renewal.done", { date: formatDate(newEnd) }));
      else navigate("/admin/invoices");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t("renewal.title")}
      description={`${service.plan_detail?.tariff_name || ""} · #${service.id}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("auth.cancel")}</Button>
          <Button onClick={submit} loading={saving} disabled={!selected || (payNow && !enough)} icon={payNow ? LuWallet : LuFileText}>
            {payNow ? t("renewal.pay_button", { amount: formatMoney(total) }) : t("renewal.invoice_button")}
          </Button>
        </>
      }
    >
      {options === null && !error ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
        </div>
      ) : options && options.length === 0 ? (
        <Alert tone="warning">{t("renewal.no_options")}</Alert>
      ) : (
        <div className="space-y-5">
          {options && (
            <div>
              <p className="mb-2 text-sm font-medium text-slate-900 dark:text-white">{t("renewal.choose_period")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {options.map((o) => (
                  <ChoiceCard
                    key={o.plan}
                    selected={months === o.period_months}
                    onClick={() => setMonths(o.period_months)}
                    title={t("duration_period", { count: o.period_months })}
                    description={`${formatMoney(o.monthly_price)} / ${t("per_month")}${Number(o.discount) > 0 ? ` · −${o.discount}%` : ""}`}
                    aside={formatMoney(o.total)}
                  />
                ))}
              </div>
            </div>
          )}

          {newEnd && (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/50">
              <span className="text-slate-500 dark:text-slate-400">{t("renewal.new_end")}</span>
              <span className="tabular font-semibold text-slate-900 dark:text-white">
                {service.renewal_date ? `${formatDate(service.renewal_date)} → ` : ""}
                {formatDate(newEnd)}
              </span>
            </div>
          )}

          {selected && (
            <div>
              <p className="mb-2 text-sm font-medium text-slate-900 dark:text-white">{t("renewal.how_to_pay")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <ChoiceCard
                  selected={payNow}
                  onClick={() => {
                    setPayNow(true);
                    setPayTouched(true);
                  }}
                  icon={LuWallet}
                  title={t("pay_method.balance")}
                  description={balance !== null ? `${t("nav.balance")}: ${formatMoney(balance)}` : ""}
                />
                <ChoiceCard
                  selected={!payNow}
                  onClick={() => {
                    setPayNow(false);
                    setPayTouched(true);
                  }}
                  icon={LuFileText}
                  title={t("renewal.invoice_title")}
                  description={t("renewal.invoice_text")}
                />
              </div>
            </div>
          )}

          {payNow && selected && !enough && (
            <Alert tone="warning" action={<Button to="/admin/payments" size="sm" variant="secondary" className="shrink-0">{t("invoices_page.top_up_balance")}</Button>}>
              {t("cart_page.balance_short", { amount: formatMoney(total - Number(balance || 0)) })}
            </Alert>
          )}
        </div>
      )}
      {error && <Alert tone="danger" className="mt-4">{error}</Alert>}
    </Modal>
  );
};

const OrderServiceDetail = () => {
  const { t } = useTranslation();
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [renewOpen, setRenewOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [autoSaving, setAutoSaving] = useState(false);

  const load = useCallback(
    () =>
      orderApi
        .service(serviceId)
        .then(({ data }) => setService(data))
        .catch((err) => setError(getErrorMessage(err, t("error_msg")))),
    [serviceId, t]
  );

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const toggleAuto = async (enabled) => {
    setAutoSaving(true);
    try {
      const { data } = await orderApi.setAutoRenew(service.id, enabled);
      setService(data);
      setNotice({ tone: "success", text: t(enabled ? "renewal.auto_on" : "renewal.auto_off") });
    } catch (err) {
      setNotice({ tone: "danger", text: getErrorMessage(err) });
    } finally {
      setAutoSaving(false);
    }
  };

  if (loading) return <PageLoader />;

  if (error || !service) {
    return (
      <Card>
        <EmptyState
          icon={LuServerOff}
          title={t("service_not_found_title")}
          text={error || t("error_msg")}
          action={<Button to="/admin/services" variant="secondary" icon={LuArrowLeft}>{t("service_detail.back")}</Button>}
        />
      </Card>
    );
  }

  const Icon = serviceIcon(service.service_type);
  const typeKey = CONFIG_KEYS.find((k) => service[k]);
  const config = (typeKey && service[typeKey]) || {};
  const configRows = Object.entries(config).filter(([k, v]) => !HIDDEN_CONFIG.has(k) && v !== null && v !== "" && typeof v !== "object");
  const plan = service.plan_detail || {};
  const typeLabel = t(`overview_type.${service.service_type || "unknown"}`);
  const labelFor = (key) => (CONFIG_LABELS[key]?.key ? t(CONFIG_LABELS[key].key) : CONFIG_LABELS[key]?.text || key);
  const left = service.days_left;
  const pendingRenewal = service.pending_renewal;
  const canToggleAuto = ["active", "expired", "suspended"].includes(service.status);

  return (
    <>
      <Button to="/admin/services" variant="ghost" size="sm" icon={LuArrowLeft} className="-ml-2 mb-4">
        {t("service_detail.back")}
      </Button>

      <Card className="mb-6 overflow-hidden">
        <div className="relative bg-gradient-to-br from-logo via-brand-900 to-brand-700 px-6 py-6 text-white sm:px-8">
          <div className="absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:18px_18px]" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/20">
                <Icon className="h-7 w-7" />
              </span>
              <div>
                <p className="text-sm text-white/70">{typeLabel}</p>
                <h1 className="text-2xl font-semibold !text-white">{plan.tariff_name || t("service_details")}</h1>
                <p className="tabular mt-0.5 text-sm text-white/70">{t("order_number", { number: service.user_order_number })}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={service.status} />
              {service.can_renew && (
                <Button size="sm" variant="secondary" icon={LuRefreshCw} onClick={() => setRenewOpen(true)}>
                  {t("renewal.button")}
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="grid gap-6 px-6 py-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          <Metric icon={LuWallet} label={t("services_page.monthly")} value={formatMoney(service.price_per_month)} hint={t("duration_period", { count: plan.period_months || 1 })} />
          <Metric icon={LuReceipt} label={t("total_cost")} value={formatMoney(service.total_cost)} />
          <Metric icon={LuCalendarCheck} label={t("activation_date")} value={service.activation_date ? formatDate(service.activation_date) : t("not_set")} />
          <Metric
            icon={LuCalendarClock}
            label={t("renewal_date")}
            value={service.renewal_date ? formatDate(service.renewal_date) : t("not_set")}
            hint={left !== null ? (left >= 0 ? t("services_page.days_left", { count: left }) : t("renewal.overdue_days", { count: -left })) : null}
            hintTone={left !== null && left <= 7 ? "font-medium text-amber-600 dark:text-amber-400" : null}
          />
        </div>
      </Card>

      {notice && (
        <Alert tone={notice.tone} className="mb-6" onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {service.status === "pending" && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t("service_detail.pending_title")}
          action={<Button to="/admin/invoices" size="sm" variant="secondary" className="shrink-0">{t("pay_now")}</Button>}
        >
          {t("service_detail.pending_text")}
        </Alert>
      )}

      {pendingRenewal ? (
        <Alert
          tone="warning"
          className="mb-6"
          title={t("renewal.pending_title")}
          action={<Button to="/admin/invoices" size="sm" variant="secondary" className="shrink-0">{t("pay_now")}</Button>}
        >
          {t("renewal.pending_text", {
            number: pendingRenewal.number,
            period: t("duration_period", { count: pendingRenewal.months }),
            amount: formatMoney(pendingRenewal.total),
          })}
        </Alert>
      ) : (
        service.can_renew &&
        left !== null &&
        left <= 7 && (
          <Alert
            tone={left < 0 ? "danger" : "warning"}
            className="mb-6"
            title={left < 0 ? t("renewal.expired_title") : t("renewal.expiring_title", { count: left })}
            action={<Button size="sm" className="shrink-0" icon={LuRefreshCw} onClick={() => setRenewOpen(true)}>{t("renewal.button")}</Button>}
          >
            {left < 0 ? t("renewal.expired_text") : t("renewal.expiring_text")}
          </Alert>
        )
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t("service_detail.configuration")} description={typeLabel} />
          <CardBody className="py-2">
            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
              {configRows.map(([key, value]) => (
                <DetailRow key={key} label={labelFor(key)}>
                  <span className="break-all">{String(value)}</span>
                </DetailRow>
              ))}
              <DetailRow label={t("service_id")}>#{service.id}</DetailRow>
              <DetailRow label={t("order_reference")}>#{service.user_order_number}</DetailRow>
              <DetailRow label={t("invoice_option")}>{t(`service_detail.invoice_${service.invoice_option || "manual"}`)}</DetailRow>
              <DetailRow label={t("status_panel.billing_cycle")}>{t("duration_period", { count: plan.period_months || 1 })}</DetailRow>
              {Number(plan.discount) > 0 && <DetailRow label={t("discount")}>{plan.discount}%</DetailRow>}
            </dl>
          </CardBody>
        </Card>

        <div className="space-y-6">
          {(service.renewal_date || canToggleAuto) && (
            <Card>
              <CardHeader title={t("renewal.card_title")} />
              <CardBody className="space-y-5">
                <TermProgress service={service} />
                {service.can_renew && (
                  <Button block icon={LuRefreshCw} onClick={() => setRenewOpen(true)}>
                    {t("renewal.button")}
                  </Button>
                )}
                {canToggleAuto && (
                  <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{t("renewal.auto_title")}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("renewal.auto_text")}</p>
                    </div>
                    <Switch checked={Boolean(service.auto_renew)} onChange={toggleAuto} disabled={autoSaving} label={t("renewal.auto_title")} />
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          <Card className="h-fit">
            <CardHeader title={t("actions.title")} />
            <CardBody className="space-y-2.5">
              <Button to="/admin/invoices" variant="secondary" block icon={LuReceipt}>
                {t("actions.invoice")}
              </Button>
              <Button to="/admin/support/help" variant="secondary" block icon={LuLifeBuoy}>
                {t("actions.support")}
              </Button>
              <p className="pt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("service_detail.cancel_hint")}</p>
            </CardBody>
          </Card>
        </div>
      </div>

      {service.can_renew && (
        <RenewModal
          service={service}
          open={renewOpen}
          onClose={() => setRenewOpen(false)}
          onDone={(text) => {
            setRenewOpen(false);
            setNotice({ tone: "success", text });
            load();
          }}
        />
      )}
    </>
  );
};

export default OrderServiceDetail;
