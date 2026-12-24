import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuArrowRight, LuDatabase, LuGlobe, LuHardDrive, LuPlus, LuSearch, LuServer } from "react-icons/lu";
import { Alert, Button, Card, EmptyState, Input, PageHeader, Skeleton, StatusBadge, Tabs } from "components/ui";
import { formatDate, formatMoney, getErrorMessage, listFrom, orderApi } from "service/api";

export const SERVICE_ICONS = { hosting: LuGlobe, vps: LuServer, vds: LuHardDrive, colocation: LuDatabase };
export const serviceIcon = (type) => SERVICE_ICONS[type] || LuServer;

const STATUS_FILTERS = ["all", "active", "pending", "suspended", "expired", "canceled"];

const ServiceRow = ({ service }) => {
  const { t } = useTranslation();
  const Icon = serviceIcon(service.service_type);
  // Server hisoblaydi (faol yoki muddati o'tgan xizmatlar uchun; manfiy — o'tib ketgan)
  const left = service.days_left ?? null;
  return (
    <Link
      to={`/admin/order-services/${service.id}`}
      className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6 md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_120px_auto]"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-slate-900 dark:text-white">{service.plan?.tariff_name}</span>
        <span className="tabular block text-xs text-slate-500 dark:text-slate-400">
          #{service.user_order_number} · {t("duration_period", { count: service.plan?.period_months || 1 })}
        </span>
      </span>
      <span className="hidden md:block">
        <span className="tabular block text-sm font-semibold text-slate-900 dark:text-white">{formatMoney(service.price_per_month)}</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">{t("per_month")}</span>
      </span>
      <span className="hidden md:block">
        <span className="tabular block text-sm text-slate-700 dark:text-slate-200">{formatDate(service.renewal_date)}</span>
        {left !== null && (
          <span className={left <= 7 ? "block text-xs font-medium text-amber-600 dark:text-amber-400" : "block text-xs text-slate-500 dark:text-slate-400"}>
            {left >= 0 ? t("services_page.days_left", { count: left }) : t("renewal.overdue_days", { count: -left })}
            {service.invoice_option === "auto" && <span className="ml-1 text-slate-400" title={t("renewal.auto_title")}>· {t("renewal.auto_short")}</span>}
          </span>
        )}
      </span>
      <span className="justify-self-end md:justify-self-start">
        <StatusBadge status={service.status} />
      </span>
      <LuArrowRight className="hidden h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-slate-600 md:block" />
    </Link>
  );
};

const Services = () => {
  const { t } = useTranslation();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    orderApi
      .services({ limit: 100 })
      .then(({ data }) => setServices(listFrom(data)))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(
    () => STATUS_FILTERS.reduce((acc, s) => ({ ...acc, [s]: s === "all" ? services.length : services.filter((x) => x.status === s).length }), {}),
    [services]
  );

  const visible = services.filter((s) => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || s.plan?.tariff_name?.toLowerCase().includes(q) || String(s.user_order_number).includes(q);
    return (status === "all" || s.status === status) && matchesQuery;
  });

  const tabs = STATUS_FILTERS.filter((s) => s === "all" || counts[s] > 0).map((s) => ({
    value: s,
    label: s === "all" ? t("all_statuses") : t(s),
    count: counts[s],
  }));

  return (
    <>
      <PageHeader
        title={t("My Products and Services")}
        description={t("detailed information")}
        actions={
          <Button to="/admin/order" icon={LuPlus}>
            {t("nav.cta_button")}
          </Button>
        }
      />

      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <Tabs tabs={tabs} value={status} onChange={setStatus} />
          <Input icon={LuSearch} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search_orders")} className="lg:w-72" />
        </div>

        <div className="hidden grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_120px_auto] gap-4 bg-slate-50/70 px-6 py-2.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:bg-slate-800/30 dark:text-slate-400 md:grid">
          <span className="w-11" />
          <span>{t("PRODUCT/SERVICE")}</span>
          <span>{t("PRICE")}</span>
          <span>{t("ACTIVE UNTIL")}</span>
          <span>{t("STATUS")}</span>
          <span className="w-4" />
        </div>

        {loading ? (
          <div className="space-y-3 p-6">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={LuServer}
            title={services.length ? t("no_orders_found") : t("services_page.empty_title")}
            text={services.length ? t("no_orders_match_search") : t("services_page.empty_text")}
            action={!services.length && <Button to="/admin/order" icon={LuPlus}>{t("nav.cta_button")}</Button>}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((service) => (
              <ServiceRow key={service.id} service={service} />
            ))}
          </div>
        )}
      </Card>
    </>
  );
};

export default Services;
