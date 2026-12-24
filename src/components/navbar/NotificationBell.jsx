import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LuAlertTriangle,
  LuBell,
  LuCalendarX,
  LuCheckCheck,
  LuCheckCircle2,
  LuFileText,
  LuMessageSquare,
  LuRefreshCw,
  LuWallet,
} from "react-icons/lu";
import { Button, cn, Skeleton } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { formatDate, formatDateTime, formatMoney, listFrom, notificationApi } from "service/api";

const POLL_MS = 60_000;

const KIND_ICONS = {
  invoice_paid: LuCheckCircle2,
  balance_topped_up: LuWallet,
  service_renewed: LuRefreshCw,
  renewal_invoice: LuFileText,
  auto_renew_failed: LuAlertTriangle,
  service_expiring: LuAlertTriangle,
  service_expired: LuCalendarX,
  ticket_reply: LuMessageSquare,
};

const LEVEL_TONES = {
  success: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
  warning: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
  danger: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400",
  info: "bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300",
};

/** Server `kind + params` yuboradi; matn foydalanuvchi tilida shu yerda yig'iladi. */
export const notificationText = (t, item) => {
  const p = item.params || {};
  const values = {
    ...p,
    amount: p.amount !== undefined ? formatMoney(p.amount) : "",
    balance: p.balance !== undefined && p.balance !== null ? formatMoney(p.balance) : "",
    date: p.date ? formatDate(p.date) : "",
    period: p.months ? t("duration_period", { count: Number(p.months) }) : "",
    count: p.days !== undefined ? Number(p.days) : undefined,
    via: p.via ? t(`pay_method.${p.via === "bank" ? "bank_transaction" : p.via}`) : "",
  };
  return {
    title: t(`notify.kind.${item.kind}.title`, values),
    body: t(`notify.kind.${item.kind}.body`, values),
  };
};

const NotificationBell = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { balance } = useShell();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState(null);
  const ref = useRef(null);

  const loadCount = useCallback(() => {
    notificationApi
      .unreadCount()
      .then(({ data }) => setUnread(data.unread || 0))
      .catch(() => {});
  }, []);

  // Sahifa almashganda, balans o'zgarganda (to'lov, to'ldirish) va har daqiqada — yangi xabarlar soni.
  // Yashirin tabda so'rov yubormaymiz.
  useEffect(() => {
    loadCount();
    const id = setInterval(() => document.visibilityState === "visible" && loadCount(), POLL_MS);
    return () => clearInterval(id);
  }, [loadCount, pathname, balance]);

  useEffect(() => {
    if (!open) return undefined;
    notificationApi
      .list()
      .then(({ data }) => setItems(listFrom(data)))
      .catch(() => setItems([]));
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAll = async () => {
    await notificationApi.markAllRead().catch(() => {});
    setItems((list) => (list || []).map((n) => ({ ...n, is_read: true })));
    setUnread(0);
  };

  const openItem = (item) => {
    if (!item.is_read) {
      notificationApi.markRead(item.id).catch(() => {});
      setItems((list) => list.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      setUnread((n) => Math.max(0, n - 1));
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  return (
    <div ref={ref} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? t("notify.aria_unread", { count: unread }) : t("notify.title")}
        className="relative"
      >
        <LuBell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="tabular absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,380px)] origin-top-right animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("notify.title")}</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">
                <LuCheckCheck className="h-3.5 w-3.5" />
                {t("notify.mark_all")}
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {items === null ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <LuBell className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("notify.empty")}</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const Icon = KIND_ICONS[item.kind] || LuBell;
                  const { title, body } = notificationText(t, item);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => openItem(item)}
                        className={cn("flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50", !item.is_read && "bg-brand-50/40 dark:bg-brand-500/5")}
                      >
                        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", LEVEL_TONES[item.level] || LEVEL_TONES.info)}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={cn("text-sm text-slate-900 dark:text-white", !item.is_read && "font-semibold")}>{title}</span>
                            {!item.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{body}</span>
                          <span className="tabular mt-1 block text-[11px] text-slate-400 dark:text-slate-500">{formatDateTime(item.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
