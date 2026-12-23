import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LuArrowRight,
  LuArrowUpRight,
  LuBookOpen,
  LuLifeBuoy,
  LuMegaphone,
  LuPackagePlus,
  LuPlus,
  LuReceipt,
  LuServer,
  LuWallet,
} from "react-icons/lu";
import { Alert, Button, Card, CardHeader, EmptyState, PageHeader, PageLoader, StatCard, StatusBadge } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { dashboardApi, formatDate, formatMoney, getErrorMessage, listFrom, supportApi } from "service/api";

const EMPTY_STATS = {
  balance: "0",
  orders: { total: 0, active: 0, expiring: 0 },
  invoices: { total: 0, paid: 0, unpaid: 0, unpaid_amount: "0" },
  tickets: { total: 0, open: 0, pending: 0 },
  recent_orders: [],
};

const QuickAction = ({ to, icon: Icon, title, text }) => (
  <Link to={to} className="group flex items-center gap-3 rounded-xl p-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-slate-800 dark:text-slate-300">
      <Icon className="h-[18px] w-[18px]" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{title}</span>
      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{text}</span>
    </span>
    <LuArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-slate-600" />
  </Link>
);

const Dashboard = () => {
  const { t } = useTranslation();
  const { user } = useShell();
  const [stats, setStats] = useState(EMPTY_STATS);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [summary, news] = await Promise.all([
          dashboardApi.summary(),
          supportApi.announcements().catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        setStats({ ...EMPTY_STATS, ...summary.data });
        setAnnouncements(listFrom(news.data).slice(0, 3));
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  if (loading) return <PageLoader />;

  const { orders, invoices, tickets } = stats;
  const recent = stats.recent_orders || [];

  return (
    <>
      <PageHeader
        eyebrow={t("dashboard_page.title")}
        title={user?.first_name ? t("dashboard_page.greeting", { name: user.first_name }) : t("dashboard_page.title")}
        description={t("dashboard_page.subtitle")}
        actions={
          <>
            <Button to="/admin/payments" variant="secondary" icon={LuWallet}>
              {t("dashboard_page.top_up")}
            </Button>
            <Button to="/admin/order" icon={LuPlus}>
              {t("nav.cta_button")}
            </Button>
          </>
        }
      />

      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      {invoices.unpaid > 0 && (
        <Alert
          tone="warning"
          className="mb-6"
          title={t("dashboard_page.unpaid_alert_title", { count: invoices.unpaid })}
          action={
            <Button to="/admin/invoices" size="sm" variant="secondary" className="shrink-0">
              {t("dashboard_page.pay_now")}
            </Button>
          }
        >
          {t("dashboard_page.unpaid_alert_text", { amount: formatMoney(invoices.unpaid_amount) })}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          to="/admin/payments"
          label={t("dashboard_page.balance")}
          value={formatMoney(stats.balance)}
          icon={LuWallet}
          footer={<span className="link inline-flex items-center gap-1 text-sm no-underline">{t("dashboard_page.top_up")} <LuArrowUpRight className="h-3.5 w-3.5" /></span>}
        />
        <StatCard
          to="/admin/services"
          label={t("dashboard_page.orders")}
          value={orders.active}
          icon={LuServer}
          tone="green"
          footer={
            <span>
              {t("dashboard_page.of_total", { total: orders.total })}
              {orders.expiring > 0 && <span className="ml-1.5 font-medium text-amber-600 dark:text-amber-400">· {orders.expiring} {t("dashboard_page.expiring")}</span>}
            </span>
          }
        />
        <StatCard
          to="/admin/invoices"
          label={t("dashboard_page.invoices")}
          value={formatMoney(invoices.unpaid_amount)}
          icon={LuReceipt}
          tone={invoices.unpaid > 0 ? "amber" : "violet"}
          footer={`${invoices.unpaid} ${t("dashboard_page.unpaid")} · ${invoices.paid} ${t("dashboard_page.paid")}`}
        />
        <StatCard
          to="/admin/support/help"
          label={t("dashboard_page.tickets")}
          value={tickets.open}
          icon={LuLifeBuoy}
          tone="violet"
          footer={tickets.pending > 0 ? <span className="font-medium text-amber-600 dark:text-amber-400">{tickets.pending} {t("dashboard_page.awaiting")}</span> : `${t("dashboard_page.open")} · ${t("dashboard_page.of_total", { total: tickets.total })}`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("dashboard_page.recent_orders")}
            description={t("dashboard_page.recent_orders_hint")}
            actions={
              <Button to="/admin/services" variant="ghost" size="sm" iconRight={LuArrowRight}>
                {t("dashboard_page.all_orders")}
              </Button>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              icon={LuServer}
              title={t("dashboard_page.no_orders")}
              text={t("dashboard_page.no_orders_text")}
              action={<Button to="/admin/order" icon={LuPlus}>{t("nav.cta_button")}</Button>}
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recent.map((item) => (
                <li key={item.id}>
                  <Link to={`/admin/order-services/${item.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                      <LuServer className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900 dark:text-white">{item.product}</span>
                      <span className="tabular block text-xs text-slate-500 dark:text-slate-400">
                        {t("orders.order")} #{item.order} · {formatDate(item.date)}
                      </span>
                    </span>
                    <StatusBadge status={item.status} />
                    <span className="tabular hidden w-32 text-right text-sm font-semibold text-slate-900 dark:text-white sm:block">{formatMoney(item.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t("dashboard_page.quick_actions")} />
            <div className="p-2">
              <QuickAction to="/admin/order" icon={LuPackagePlus} title={t("nav.cta_button")} text={t("dashboard_page.qa_order")} />
              <QuickAction to="/admin/payments" icon={LuWallet} title={t("dashboard_page.top_up")} text={t("dashboard_page.qa_topup")} />
              <QuickAction to="/admin/support/help" icon={LuLifeBuoy} title={t("New Ticket")} text={t("dashboard_page.qa_ticket")} />
              <QuickAction to="/admin/knowledge" icon={LuBookOpen} title={t("knowledge")} text={t("dashboard_page.qa_knowledge")} />
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("announcements")}
              actions={
                <Button to="/admin/announcements" variant="ghost" size="sm">
                  {t("dashboard_page.view_all")}
                </Button>
              }
            />
            {announcements.length === 0 ? (
              <EmptyState icon={LuMegaphone} title={t("No announcements at the moment")} className="py-10" />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.map((item) => (
                  <li key={item.id}>
                    <Link to="/admin/announcements" className="block px-5 py-3.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6">
                      <p className="tabular text-xs text-slate-500 dark:text-slate-400">{formatDate(item.published_at)}</p>
                      <p className="mt-0.5 line-clamp-2 text-sm font-medium text-slate-900 dark:text-white">{item.title}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
};

export default Dashboard;
