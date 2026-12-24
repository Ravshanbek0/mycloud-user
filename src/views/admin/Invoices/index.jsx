import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuCheckCircle2, LuChevronDown, LuClock, LuCreditCard, LuFileText, LuLandmark, LuPrinter, LuReceipt, LuWallet } from "react-icons/lu";
import PaymentResultNotice from "components/payment/PaymentResultNotice";
import InvoicePrintModal from "./InvoicePrint";
import { Alert, Badge, Button, Card, ChoiceCard, cn, DetailRow, EmptyState, Modal, PageHeader, Skeleton, StatCard, StatusBadge, Tabs } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { billingApi, formatDate, formatMoney, getErrorMessage, listFrom } from "service/api";

const PAY_METHODS = [
  { value: "balance", icon: LuWallet },
  { value: "click", icon: LuCreditCard },
  { value: "payme", icon: LuCreditCard },
  { value: "bank_transaction", icon: LuLandmark },
];
const ONLINE_METHODS = ["click", "payme"];

/** To'lov oynasi: usul tanlash, balans yetarliligini tekshirish, bank rekvizitlari. */
const PayModal = ({ invoice, balance, paymentDemo, onClose, onPaid }) => {
  const { t } = useTranslation();
  const [method, setMethod] = useState("balance");
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState(null); // { type, text, requisites? }
  const notEnough = method === "balance" && balance !== null && Number(balance) < Number(invoice?.total || 0);

  useEffect(() => {
    setMethod(balance !== null && Number(balance) >= Number(invoice?.total || 0) ? "balance" : "click");
    setResult(null);
  }, [invoice, balance]);

  const pay = async () => {
    setPaying(true);
    setResult(null);
    try {
      const { data } = await billingApi.payInvoice(invoice.id, method);
      if (data.redirect_url) {
        window.location.assign(data.redirect_url); // Click/Payme (yoki demo) to'lov sahifasi
        return;
      }
      if (method === "bank_transaction") {
        setResult({ type: "info", text: data.detail, requisites: data });
        return;
      }
      onPaid();
    } catch (err) {
      setResult({ type: "danger", text: getErrorMessage(err) });
    } finally {
      setPaying(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={t("invoices_page.pay_now")}
      description={invoice ? `${invoice.number} · ${t("invoices_page.order")} #${invoice.order_number}` : ""}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("auth.cancel")}</Button>
          {!result?.requisites && (
            <Button onClick={pay} loading={paying} disabled={notEnough}>
              {t("invoices_page.pay_button", { amount: formatMoney(invoice?.total || 0) })}
            </Button>
          )}
        </>
      }
    >
      {invoice && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {PAY_METHODS.map(({ value, icon }) => (
              <ChoiceCard
                key={value}
                selected={method === value}
                onClick={() => {
                  setMethod(value);
                  setResult(null);
                }}
                icon={icon}
                title={t(`pay_method.${value}`)}
                description={value === "balance" && balance !== null ? formatMoney(balance) : t(`cart_page.method_${value}`)}
              />
            ))}
          </div>
          {notEnough && (
            <Alert tone="warning" action={<Button to="/admin/payments" size="sm" variant="secondary" className="shrink-0">{t("invoices_page.top_up_balance")}</Button>}>
              {t("cart_page.balance_short", { amount: formatMoney(Number(invoice.total) - Number(balance)) })}
            </Alert>
          )}
          {paymentDemo && ONLINE_METHODS.includes(method) && <Alert tone="info">{t("payment_demo_note")}</Alert>}
          {result && (
            <Alert tone={result.type}>
              <p>{result.text}</p>
              {result.requisites && (
                <dl className="mt-3 space-y-1">
                  <p className="whitespace-pre-line">{result.requisites.requisites}</p>
                  <p>{t("invoices_page.payment_purpose")}: <b>{result.requisites.payment_purpose}</b></p>
                  <p>{t("invoices_page.amount")}: <b>{formatMoney(result.requisites.amount)}</b></p>
                </dl>
              )}
            </Alert>
          )}
        </div>
      )}
    </Modal>
  );
};

const InvoiceRow = ({ invoice, onPay, onPrint }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const unpaid = invoice.status === "unpaid";
  const overdue = unpaid && invoice.due_date && new Date(invoice.due_date) < new Date();

  return (
    <li>
      {/* Kabinet kontenti ~670-900px: amallar qatori faqat keng (xl) ekranda yonma-yon, aks holda pastda */}
      <div className="flex flex-col gap-3 px-5 py-4 sm:px-6 xl:flex-row xl:items-center xl:gap-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-4 text-left" aria-expanded={open}>
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", unpaid ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400")}>
            <LuFileText className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="whitespace-nowrap font-semibold text-slate-900 dark:text-white">{invoice.number}</span>
              {invoice.items.some((item) => item.renewal) && <Badge tone="brand">{t("renewal.badge")}</Badge>}
            </span>
            <span className="tabular block text-xs text-slate-500 dark:text-slate-400">
              {t("invoices_page.order")} #{invoice.order_number} · {formatDate(invoice.invoice_date)}
            </span>
          </span>
          <span className="hidden text-right md:block">
            <span className="block text-xs text-slate-500 dark:text-slate-400">{unpaid ? t("invoices_page.due_date") : t("invoices_page.paid_date")}</span>
            <span className={cn("tabular block text-sm", overdue ? "font-medium text-red-600 dark:text-red-400" : "text-slate-700 dark:text-slate-200")}>
              {formatDate(unpaid ? invoice.due_date : invoice.paid_at)}
            </span>
          </span>
          <LuChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} />
        </button>
        <div className="flex items-center justify-between gap-3 sm:justify-end sm:gap-4">
          <Button variant="ghost" size="icon" onClick={() => onPrint(invoice)} aria-label={t("invoice_print.print")} title={t("invoice_print.print")}>
            <LuPrinter className="h-4 w-4" />
          </Button>
          <StatusBadge status={invoice.status} kind="invoice" />
          <span className="tabular w-36 text-right font-semibold text-slate-900 dark:text-white">{formatMoney(invoice.total)}</span>
          {unpaid ? (
            <Button size="sm" onClick={() => onPay(invoice)}>{t("invoices_page.pay_now")}</Button>
          ) : (
            <span className="hidden w-[84px] xl:block" />
          )}
        </div>
      </div>
      {open && (
        <div className="animate-fade-in border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/20 sm:px-6">
          <dl className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {invoice.items.map((item) => (
              <DetailRow
                key={item.id}
                label={
                  <Link to={`/admin/order-services/${item.id}`} className="hover:text-brand-600 dark:hover:text-brand-300">
                    {item.renewal
                      ? t("renewal.invoice_line", { name: item.plan?.tariff_name, period: t("duration_period", { count: item.plan?.period_months || 1 }) })
                      : `${item.plan?.tariff_name} · ${t("duration_period", { count: item.plan?.period_months || 1 })}`}
                  </Link>
                }
              >
                {formatMoney(item.total_cost)}
              </DetailRow>
            ))}
            {Number(invoice.discount) > 0 && (
              <DetailRow label={t("invoices_page.discount")}>
                <span className="text-emerald-600 dark:text-emerald-400">−{formatMoney(invoice.discount)}</span>
              </DetailRow>
            )}
          </dl>
        </div>
      )}
    </li>
  );
};

const InvoicePage = () => {
  const { t } = useTranslation();
  const { refresh } = useShell();
  const [tab, setTab] = useState("unpaid");
  const [all, setAll] = useState([]);
  const [balance, setBalance] = useState(null);
  const [paymentDemo, setPaymentDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [paying, setPaying] = useState(null);
  const [printing, setPrinting] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [invoicesRes, summaryRes] = await Promise.all([billingApi.invoices(), billingApi.summary().catch(() => ({ data: null }))]);
      const list = listFrom(invoicesRes.data);
      setAll(list);
      // To'lanmagan bo'lmasa, bo'sh tab o'rniga to'langanlarni ochamiz
      setTab((current) => (current === "unpaid" && !list.some((i) => i.status === "unpaid") && list.length ? "paid" : current));
      setBalance(summaryRes.data ? summaryRes.data.balance : null);
      setPaymentDemo(Boolean(summaryRes.data?.payment_demo));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unpaid = all.filter((i) => i.status === "unpaid");
  const paid = all.filter((i) => i.status === "paid");
  const sum = (list) => list.reduce((total, inv) => total + Number(inv.total || 0), 0);
  const visible = tab === "all" ? all : tab === "unpaid" ? unpaid : paid;

  return (
    <>
      <PageHeader title={t("invoices_page.title")} description={t("invoices_page.subtitle")} />
      <PaymentResultNotice />
      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={t("invoices_page.total_unpaid")} value={formatMoney(sum(unpaid))} icon={LuClock} tone="amber" footer={`${unpaid.length} ${t("invoices_page.tab_unpaid").toLowerCase()}`} />
        <StatCard label={t("invoices_page.total_paid")} value={formatMoney(sum(paid))} icon={LuCheckCircle2} tone="green" footer={`${paid.length} ${t("invoices_page.tab_paid").toLowerCase()}`} />
        <StatCard label={t("invoices_page.total_invoices")} value={all.length} icon={LuReceipt} />
      </div>

      <Card>
        <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800 sm:px-6">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "unpaid", label: t("invoices_page.tab_unpaid"), count: unpaid.length },
              { value: "paid", label: t("invoices_page.tab_paid"), count: paid.length },
              { value: "all", label: t("all_statuses"), count: all.length },
            ]}
          />
        </div>
        {loading ? (
          <div className="space-y-3 p-6">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : visible.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((invoice) => (
              <InvoiceRow key={invoice.id} invoice={invoice} onPay={setPaying} onPrint={setPrinting} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={tab === "unpaid" ? LuCheckCircle2 : LuReceipt}
            title={t(`invoices_page.empty_${tab === "all" ? "paid" : tab}_title`)}
            text={t(`invoices_page.empty_${tab === "all" ? "paid" : tab}_text`)}
          />
        )}
      </Card>

      <InvoicePrintModal invoice={printing} onClose={() => setPrinting(null)} />

      <PayModal
        invoice={paying}
        balance={balance}
        paymentDemo={paymentDemo}
        onClose={() => setPaying(null)}
        onPaid={() => {
          setPaying(null);
          load();
          refresh();
        }}
      />
    </>
  );
};

export default InvoicePage;
