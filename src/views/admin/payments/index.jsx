import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuArrowDownLeft, LuArrowUpRight, LuCreditCard, LuDownload, LuPlus, LuSearch, LuWallet } from "react-icons/lu";
import { Alert, Button, Card, CardBody, CardHeader, ChoiceCard, cn, EmptyState, Field, Input, PageHeader, Skeleton, StatusBadge, Tabs } from "components/ui";
import PaymentResultNotice from "components/payment/PaymentResultNotice";
import { billingApi, formatDateTime, formatMoney, getErrorMessage, listFrom } from "service/api";

const TOPUP_METHODS = ["click", "payme"];
const PROVIDER_NAMES = { click: "Click", payme: "Payme", bank: "Bank", bank_transaction: "Bank" };
const MIN_TOPUP = 1000;

/** Balansga ta'sir qilgan tranzaksiya (karta/bank orqali to'g'ridan-to'g'ri to'langan invoys emas). */
const affectsBalance = (p) => p.balance_after !== null && p.balance_after !== undefined;

/** Joriy ro'yxatni CSV qilib yuklab beradi (Excel o'qishi uchun BOM bilan). */
const exportCsv = (rows, t) => {
  const header = ["ID", t("payments_page.csv.date"), t("payments_page.csv.description"), t("payments_page.csv.direction"),
    t("payments_page.csv.status"), t("payments_page.csv.amount"), t("payments_page.csv.invoice")];
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((p) =>
    [p.id, p.date, describe(p, t) + (affectsBalance(p) ? "" : ` (${PROVIDER_NAMES[p.provider] || p.provider})`),
      t(`payments_page.${p.type}`), t(p.status), p.amount, p.invoice_number || ""]
      .map(escape)
      .join(",")
  );
  const blob = new Blob(["\uFEFF" + [header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

/** Backend tavsifi o'zbekcha saqlanadi; interfeys tilida turi bo'yicha ko'rsatamiz. */
const describe = (p, t) => {
  if (p.kind === "deposit") return t("payments_page.kind.deposit");
  if (p.kind === "payment") return t("payments_page.kind.payment", { invoice: p.invoice_number || "" });
  if (p.kind === "refund") return t("payments_page.kind.refund");
  return p.description;
};

const Payments = () => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState("all");
  const [amount, setAmount] = useState(100000);
  const [topUpMethod, setTopUpMethod] = useState("click");
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [topUpError, setTopUpError] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({ balance: "0", total_income: "0", total_expenses: "0", payment_demo: false });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [txRes, summaryRes] = await Promise.all([billingApi.transactions(), billingApi.summary()]);
        setTransactions(listFrom(txRes.data));
        setSummary(summaryRes.data);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const currentPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transactions
      .filter((p) => activeTab === "all" || p.type === activeTab)
      .filter(
        (p) =>
          !term ||
          describe(p, t).toLowerCase().includes(term) ||
          (p.invoice_number || "").toLowerCase().includes(term) ||
          String(p.id).includes(term)
      );
  }, [transactions, activeTab, search, t]);

  // Balansning sof o'zgarishi: faqat bajarilgan va balansga ta'sir qilgan tranzaksiyalar.
  // Click/bank orqali to'g'ridan-to'g'ri to'langan invoyslar balansga tegmaydi.
  const totalAmount = currentPayments
    .filter((p) => p.status === "completed" && affectsBalance(p))
    .reduce((sum, p) => sum + (p.type === "incoming" ? 1 : -1) * Number(p.amount), 0);

  const handleTopUp = async () => {
    setTopUpError(null);
    if (!amount || amount < MIN_TOPUP) {
      setTopUpError(t("payments_page.min_amount", { amount: formatMoney(MIN_TOPUP) }));
      return;
    }
    setTopUpLoading(true);
    try {
      const { data } = await billingApi.topUp(amount, topUpMethod);
      window.location.assign(data.redirect_url);
    } catch (err) {
      setTopUpError(getErrorMessage(err));
    } finally {
      setTopUpLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t("Payment History")}
        description={t("Manage your account balance and payment activities")}
      />
      <PaymentResultNotice />
      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          {/* Balans kartasi */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-logo via-brand-900 to-brand-700 p-6 text-white shadow-pop">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-accent-500/20 blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-white/70">{t("Current Balance")}</p>
                <LuWallet className="h-5 w-5 text-white/60" />
              </div>
              <p className="tabular mt-2 text-[32px] font-semibold leading-tight">{formatMoney(summary.balance)}</p>
              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/15 pt-4">
                <div>
                  <p className="flex items-center gap-1 text-xs text-white/60">
                    <LuArrowDownLeft className="h-3.5 w-3.5" />
                    {t("Total Income")}
                  </p>
                  <p className="tabular mt-0.5 text-sm font-semibold">{formatMoney(summary.total_income)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-xs text-white/60">
                    <LuArrowUpRight className="h-3.5 w-3.5" />
                    {t("Total Expenses")}
                  </p>
                  <p className="tabular mt-0.5 text-sm font-semibold">{formatMoney(summary.total_expenses)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Balansni to'ldirish */}
          <Card>
            <CardHeader title={t("Top up your balance")} />
            <CardBody className="space-y-4">
              <Field label={t("Amount")} htmlFor="topup-amount" error={topUpError}>
                <Input
                  id="topup-amount"
                  inputMode="numeric"
                  value={amount ? Number(amount).toLocaleString("ru-RU") : ""}
                  onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, "")))}
                  invalid={Boolean(topUpError)}
                  suffix={t("UZS")}
                  className="tabular text-lg font-semibold"
                />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                {[50000, 100000, 200000].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setAmount(value)}
                    className={cn(
                      "tabular rounded-lg border py-2 text-sm font-medium transition",
                      amount === value
                        ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"
                        : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    )}
                  >
                    {value.toLocaleString("ru-RU")}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {TOPUP_METHODS.map((m) => (
                  <ChoiceCard key={m} selected={topUpMethod === m} onClick={() => setTopUpMethod(m)} icon={LuCreditCard} title={t(`pay_method.${m}`)} />
                ))}
              </div>
              {summary.payment_demo && <Alert tone="info">{t("payment_demo_note")}</Alert>}
              <Button block size="lg" icon={LuPlus} loading={topUpLoading} onClick={handleTopUp}>
                {t("Add Funds")}
              </Button>
            </CardBody>
          </Card>
        </div>

        {/* Tranzaksiyalar */}
        <Card className="h-fit">
          <CardHeader
            title={t("Payment History")}
            actions={
              <Button variant="secondary" size="sm" icon={LuDownload} onClick={() => exportCsv(currentPayments, t)} disabled={!currentPayments.length}>
                {t("Export")}
              </Button>
            }
          />
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800 sm:px-6 md:flex-row md:items-center md:justify-between">
            <Tabs
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { value: "all", label: t("All Payments") },
                { value: "incoming", label: t("Incoming") },
                { value: "outgoing", label: t("Outgoing") },
              ]}
            />
            <Input icon={LuSearch} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search payments...")} className="md:w-64" />
          </div>

          {loading ? (
            <div className="space-y-3 p-6">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : currentPayments.length ? (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {currentPayments.map((payment) => {
                  const incoming = payment.type === "incoming";
                  const failed = payment.status === "failed";
                  // Click/Payme kartasi orqali to'g'ridan-to'g'ri to'langan invoys: balansdan yechilmagan
                  const viaCard = !incoming && payment.status === "completed" && !affectsBalance(payment);
                  const providerName = PROVIDER_NAMES[payment.provider] || payment.provider;
                  return (
                    <li key={payment.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                          incoming
                            ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                            : viaCard
                              ? "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                        )}
                      >
                        {incoming ? (
                          <LuArrowDownLeft className="h-[18px] w-[18px]" />
                        ) : viaCard ? (
                          <LuCreditCard className="h-[18px] w-[18px]" />
                        ) : (
                          <LuArrowUpRight className="h-[18px] w-[18px]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{describe(payment, t)}</p>
                        <p className="tabular flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(payment.date)} · #{payment.id}
                          {viaCard && <span>· {t("payments_page.card_paid", { provider: providerName })}</span>}
                        </p>
                      </div>
                      {payment.status !== "completed" && <StatusBadge status={payment.status} />}
                      <div className="text-right">
                        <span
                          className={cn(
                            "tabular block whitespace-nowrap text-sm font-semibold",
                            failed
                              ? "text-slate-400 line-through"
                              : incoming
                                ? "text-emerald-600 dark:text-emerald-400"
                                : viaCard
                                  ? "text-slate-500 dark:text-slate-400"
                                  : "text-slate-900 dark:text-white"
                          )}
                        >
                          {/* Karta orqali to'lovda ishora qo'yilmaydi: balans o'zgarmagan */}
                          {incoming ? "+ " : viaCard ? "" : "− "}
                          {formatMoney(payment.amount)}
                        </span>
                        {viaCard && (
                          <span className="hidden text-[11px] font-medium text-sky-600 dark:text-sky-400 sm:block">{t("payments_page.card_badge")}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-between gap-4 border-t border-slate-100 px-5 py-3 text-sm dark:border-slate-800 sm:px-6">
                <span className="text-slate-500 dark:text-slate-400">{t("payments_page.net_change")}</span>
                <span className={cn("tabular font-semibold", totalAmount >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-900 dark:text-white")}>
                  {totalAmount > 0 ? "+" : ""}
                  {formatMoney(totalAmount)}
                </span>
              </div>
              {currentPayments.some((p) => p.type === "outgoing" && p.status === "completed" && !affectsBalance(p)) && (
                <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:px-6">
                  {t("payments_page.ledger_note")}
                </p>
              )}
            </>
          ) : (
            <EmptyState icon={LuWallet} title={t("No payments found")} text={t("Get started by making your first payment")} />
          )}
        </Card>
      </div>
    </>
  );
};

export default Payments;
