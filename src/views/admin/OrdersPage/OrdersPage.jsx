import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { LuChevronDown, LuPackage, LuPlus, LuRefreshCw, LuXCircle } from "react-icons/lu";
import { Badge, Button, Card, cn, EmptyState, Modal, PageHeader, Skeleton, StatusBadge } from "components/ui";
import { serviceIcon } from "views/admin/services";
import { formatDateTime, formatMoney, getErrorMessage, listFrom, orderApi } from "service/api";

const OrderDetails = ({ details, onCancel, cancellingId }) => {
  const { t } = useTranslation();
  return (
    <div className="animate-fade-in border-t border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/20 sm:px-6">
      <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
        {details.renewal && (
          <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-brand-300 dark:ring-slate-700">
              <LuRefreshCw className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <Link to={`/admin/order-services/${details.renewal.service}`} className="font-medium text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300">
                {details.renewal.tariff_name}
              </Link>
              <p className="tabular text-xs text-slate-500 dark:text-slate-400">
                {t("renewal.order_line", { period: t("duration_period", { count: Number(details.renewal.months) || 1 }) })}
              </p>
            </div>
          </li>
        )}
        {details.order_services.map((service) => {
          const Icon = serviceIcon(service.service_type);
          return (
            <li key={service.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <Link to={`/admin/order-services/${service.id}`} className="font-medium text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300">
                  {service.plan.tariff_name}
                </Link>
                <p className="tabular text-xs text-slate-500 dark:text-slate-400">
                  {t("duration_period", { count: Number(service.plan.period_months) || 1 })} · {formatMoney(service.price_per_month)} / {t("per_month")}
                  {Number(service.plan.discount) > 0 && <> · −{service.plan.discount}%</>}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={service.status} />
                {service.status === "pending" && (
                  <Button size="xs" variant="ghost" icon={LuXCircle} loading={cancellingId === service.id} onClick={() => onCancel(service)} className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10">
                    {t("orders.cancel")}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-200/70 pt-3 text-sm dark:border-slate-800">
        <span className="text-slate-500 dark:text-slate-400">
          {t("payment_method")}: <span className="font-medium text-slate-700 dark:text-slate-200">{t(`pay_method.${details.payment_method}`, details.payment_method)}</span>
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          {t("orders.total")}: <span className="tabular font-semibold text-slate-900 dark:text-white">{formatMoney(details.total_cost)}</span>
        </span>
      </div>
    </div>
  );
};

const OrdersPage = () => {
  const { t } = useTranslation();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [details, setDetails] = useState({});
  const [loadingId, setLoadingId] = useState(null);
  const [cancel, setCancel] = useState(null); // { orderId, service }
  const [cancellingId, setCancellingId] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const { data } = await orderApi.list({ limit: 100 });
      setOrders(listFrom(data));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const loadDetails = async (orderId) => {
    const { data } = await orderApi.withServices(orderId);
    setDetails((prev) => ({ ...prev, [orderId]: data }));
  };

  const toggle = async (orderId) => {
    if (expanded === orderId) return setExpanded(null);
    if (!details[orderId]) {
      setLoadingId(orderId);
      try {
        await loadDetails(orderId);
      } catch (err) {
        toast.error(getErrorMessage(err));
        return;
      } finally {
        setLoadingId(null);
      }
    }
    setExpanded(orderId);
  };

  // Faqat to'lanmagan (pending) xizmatni bekor qilish mumkin — backend qoidasi bilan bir xil
  const confirmCancel = async () => {
    const { orderId, service } = cancel;
    setCancel(null);
    setCancellingId(service.id);
    try {
      await orderApi.cancelService(service.id);
      toast.success(t("orders.cancelled"));
      await Promise.all([loadDetails(orderId), loadOrders()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <>
      <PageHeader
        title={t("orders.title")}
        description={t("orders.subtitle")}
        actions={
          <>
            <Button to="/admin/services" variant="secondary">{t("orders.all_services")}</Button>
            <Button to="/admin/order" icon={LuPlus}>{t("nav.cta_button")}</Button>
          </>
        }
      />

      <Card>
        {loading ? (
          <div className="space-y-3 p-6">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={LuPackage}
            title={t("orders.empty_title")}
            text={t("orders.empty_text")}
            action={<Button to="/admin/order" icon={LuPlus}>{t("nav.cta_button")}</Button>}
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {orders.map((order) => {
              const open = expanded === order.id && details[order.id];
              return (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => toggle(order.id)}
                    aria-expanded={Boolean(open)}
                    className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <LuPackage className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {t("orders.order")} #{order.user_order_number || order.id}
                        </span>
                        {order.renewal && <Badge tone="brand">{t("renewal.badge")}</Badge>}
                        {Number(order.discount_amount) > 0 && <Badge tone="green">{order.coupon || t("discount")}</Badge>}
                      </span>
                      <span className="tabular block text-xs text-slate-500 dark:text-slate-400">{formatDateTime(order.order_date)}</span>
                    </span>
                    <StatusBadge status={order.status} kind="order" />
                    <span className="tabular hidden w-36 text-right font-semibold text-slate-900 dark:text-white sm:block">{formatMoney(order.total_cost)}</span>
                    <LuChevronDown className={cn("h-5 w-5 shrink-0 text-slate-400 transition-transform", open && "rotate-180", loadingId === order.id && "animate-pulse")} />
                  </button>
                  {open && <OrderDetails details={details[order.id]} cancellingId={cancellingId} onCancel={(service) => setCancel({ orderId: order.id, service })} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal
        open={Boolean(cancel)}
        onClose={() => setCancel(null)}
        title={t("orders.cancel")}
        description={t("orders.confirm_cancel")}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancel(null)}>{t("auth.cancel")}</Button>
            <Button variant="danger" onClick={confirmCancel}>{t("orders.cancel")}</Button>
          </>
        }
      >
        {cancel && <p className="font-medium text-slate-900 dark:text-white">{cancel.service.plan.tariff_name}</p>}
      </Modal>
    </>
  );
};

export default OrdersPage;
