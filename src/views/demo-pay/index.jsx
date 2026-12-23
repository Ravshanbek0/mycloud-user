import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuCheckCircle2, LuCreditCard, LuLock, LuShieldCheck, LuXCircle } from "react-icons/lu";
import Logo from "components/brand/Logo";
import { Alert, Button, Card, EmptyState, Spinner } from "components/ui";
import { billingApi, formatMoney, getErrorMessage } from "service/api";

/**
 * Demo to'lov shlyuzi.
 *
 * Backend `PAYMENT_DEMO_MODE=true` bo'lsa Click/Payme o'rniga shu sahifaga yo'naltiriladi.
 * Haqiqiy pul harakati yo'q: "To'lash" bosilganda backend to'lovni haqiqiy callback
 * ishlatadigan servis orqali qayd etadi (hisob-faktura to'lanadi / balans oshadi).
 */
const PROCESSING_DELAY_MS = 1200;
const REDIRECT_DELAY_MS = 2500;

const DemoPay = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const session = params.get("session");

  const [checkout, setCheckout] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // paid | cancelled

  useEffect(() => {
    if (!session) {
      setError(t("demo_pay.invalid_session"));
      return;
    }
    billingApi
      .demoCheckout(session)
      .then(({ data }) => setCheckout(data))
      .catch((err) => setError(getErrorMessage(err)));
  }, [session, t]);

  const returnTo = (status) => `${checkout?.return_path || "/admin/default"}?payment=${status}`;

  useEffect(() => {
    if (!result) return undefined;
    const timer = setTimeout(() => navigate(returnTo(result), { replace: true }), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const submit = async (outcome) => {
    setBusy(true);
    setError(null);
    try {
      // Haqiqiy shlyuzdagi kabi qisqa "ishlov berish" bosqichi
      if (outcome === "success") await new Promise((r) => setTimeout(r, PROCESSING_DELAY_MS));
      const { data } = await billingApi.demoConfirm(session, outcome);
      setResult(data.status);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const Row = ({ label, children, mono }) => (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={mono ? "font-mono text-slate-900 dark:text-white" : "text-right font-medium text-slate-900 dark:text-white"}>{children}</dd>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col items-center bg-slate-100 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md animate-slide-up">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <Alert tone="warning" title={t("demo_pay.banner_title")} className="mb-4">
          {t("demo_pay.banner_text")}
        </Alert>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white dark:bg-slate-800">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/60">{t("demo_pay.gateway")}</p>
              <p className="text-lg font-semibold">{checkout ? `${checkout.provider_name} · DEMO` : "DEMO"}</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
              <LuLock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="px-6 py-6">
            {!checkout && !error && (
              <div className="flex justify-center py-8">
                <Spinner className="h-7 w-7" />
              </div>
            )}

            {error && !checkout && (
              <EmptyState
                icon={LuXCircle}
                title={error}
                className="py-6"
                action={<Button to="/admin/invoices" variant="secondary">{t("demo_pay.back_to_cabinet")}</Button>}
              />
            )}

            {checkout && result && (
              <div className="py-4 text-center">
                <span
                  className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${
                    result === "paid" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                  }`}
                >
                  {result === "paid" ? <LuCheckCircle2 className="h-8 w-8" /> : <LuXCircle className="h-8 w-8" />}
                </span>
                <p className="text-xl font-semibold text-slate-900 dark:text-white">
                  {result === "paid" ? t("demo_pay.success_title") : t("demo_pay.cancelled_title")}
                </p>
                <p className="mb-6 mt-1 text-sm text-slate-500 dark:text-slate-400">{t("demo_pay.redirecting")}</p>
                <Button to={returnTo(result)} replace>{t("demo_pay.back_to_cabinet")}</Button>
              </div>
            )}

            {checkout && !result && (
              <>
                <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  <Row label={t("demo_pay.merchant")}>MyCloud</Row>
                  <Row label={t("demo_pay.purpose")}>{checkout.kind === "topup" ? t("demo_pay.purpose_topup") : t("demo_pay.purpose_invoice")}</Row>
                  <Row label={t("demo_pay.reference")} mono>{checkout.reference}</Row>
                </dl>
                <div className="mt-2 flex items-baseline justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
                  <span className="text-sm text-slate-500 dark:text-slate-400">{t("demo_pay.amount")}</span>
                  <span className="tabular text-2xl font-semibold text-slate-900 dark:text-white">{formatMoney(checkout.amount)}</span>
                </div>

                {checkout.payable ? (
                  <div className="mt-6 space-y-3">
                    <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                      <LuCreditCard className="h-5 w-5 shrink-0 text-slate-400" />
                      <span>{t("demo_pay.test_card")}</span>
                    </div>
                    {error && <Alert tone="danger">{error}</Alert>}
                    <Button variant="success" size="lg" block loading={busy} icon={LuLock} onClick={() => submit("success")}>
                      {t("demo_pay.pay", { amount: formatMoney(checkout.amount) })}
                    </Button>
                    <Button variant="ghost" block disabled={busy} onClick={() => submit("cancel")}>
                      {t("demo_pay.cancel")}
                    </Button>
                  </div>
                ) : (
                  <div className="mt-6 text-center">
                    <p className="mb-4 text-slate-700 dark:text-slate-200">{t("demo_pay.already_completed")}</p>
                    <Button to={checkout.return_path} variant="secondary">{t("demo_pay.back_to_cabinet")}</Button>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <LuShieldCheck className="h-3.5 w-3.5" />
          {t("cart_page.secure_note")}
        </p>
      </div>
    </div>
  );
};

export default DemoPay;
