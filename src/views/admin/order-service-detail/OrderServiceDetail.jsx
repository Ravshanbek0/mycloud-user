import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCalendarCheck, LuCalendarClock, LuLifeBuoy, LuReceipt, LuServerOff, LuWallet } from "react-icons/lu";
import { Alert, Button, Card, CardBody, CardHeader, DetailRow, EmptyState, PageLoader, StatusBadge } from "components/ui";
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

const Metric = ({ icon: Icon, label, value, hint }) => (
  <div className="flex items-start gap-3">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      <Icon className="h-[18px] w-[18px]" />
    </span>
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="tabular mt-0.5 font-semibold text-slate-900 dark:text-white">{value}</p>
      {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  </div>
);

const OrderServiceDetail = () => {
  const { t } = useTranslation();
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    orderApi
      .service(serviceId)
      .then(({ data }) => setService(data))
      .catch((err) => setError(getErrorMessage(err, t("error_msg"))))
      .finally(() => setLoading(false));
  }, [serviceId, t]);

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
            <StatusBadge status={service.status} />
          </div>
        </div>
        <div className="grid gap-6 px-6 py-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          <Metric icon={LuWallet} label={t("services_page.monthly")} value={formatMoney(service.price_per_month)} hint={t("duration_period", { count: plan.period_months || 1 })} />
          <Metric icon={LuReceipt} label={t("total_cost")} value={formatMoney(service.total_cost)} />
          <Metric icon={LuCalendarCheck} label={t("activation_date")} value={service.activation_date ? formatDate(service.activation_date) : t("not_set")} />
          <Metric icon={LuCalendarClock} label={t("renewal_date")} value={service.renewal_date ? formatDate(service.renewal_date) : t("not_set")} />
        </div>
      </Card>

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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("service_detail.configuration")} description={typeLabel} />
          <CardBody className="py-2">
            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
              {configRows.map(([key, value]) => (
                <DetailRow key={key} label={labelFor(key)}>
                  {String(value)}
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
    </>
  );
};

export default OrderServiceDetail;
