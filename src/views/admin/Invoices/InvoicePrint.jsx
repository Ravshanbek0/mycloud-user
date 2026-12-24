import React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { LuPrinter } from "react-icons/lu";
import Logo from "components/brand/Logo";
import { Button, Modal } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { formatDate, formatDateTime, formatMoney } from "service/api";

const STATUS_COLORS = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  unpaid: "bg-amber-50 text-amber-700 ring-amber-600/20",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-500/20",
};

const itemLabel = (t, item) =>
  item.renewal
    ? t("renewal.invoice_line", { name: item.plan?.tariff_name, period: t("duration_period", { count: item.plan?.period_months || 1 }) })
    : `${item.plan?.tariff_name} · ${t("duration_period", { count: item.plan?.period_months || 1 })}`;

/**
 * Hisob-faktura hujjati. Har doim oq "qog'oz" ko'rinishida (qorong'i mavzuda ham) —
 * ekrandagi ko'rinish va chop etilgani bir xil bo'lishi uchun.
 */
const InvoiceDocument = ({ invoice }) => {
  const { t } = useTranslation();
  const { user } = useShell();
  const company = user?.legal_entity?.company_name;
  const fullName = [user?.last_name, user?.first_name, user?.surname].filter(Boolean).join(" ");
  const address = [user?.address_1, user?.district_name, user?.city_region_name].filter(Boolean).join(", ");

  return (
    <div className="bg-white p-8 text-[13px] leading-relaxed text-slate-800">
      <div className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6">
        <div>
          <Logo />
          <p className="mt-3 text-xs text-slate-500">{t("invoice_print.issuer")}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t("invoice_print.title")}</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{invoice.number}</p>
          <span className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_COLORS[invoice.status] || STATUS_COLORS.cancelled}`}>
            {t(`invoices_page.status_${invoice.status}`)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 py-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t("invoice_print.bill_to")}</p>
          {company && <p className="mt-1.5 font-semibold text-slate-900">{company}</p>}
          <p className={company ? "" : "mt-1.5 font-semibold text-slate-900"}>{fullName || user?.email}</p>
          {address && <p className="text-slate-600">{address}</p>}
          {user?.email && <p className="text-slate-600">{user.email}</p>}
          {user?.phone_1 && <p className="text-slate-600">{user.phone_1}</p>}
        </div>
        <dl className="space-y-1 text-right">
          <div>
            <dt className="inline text-slate-500">{t("invoice_print.date")}: </dt>
            <dd className="inline font-medium text-slate-900">{formatDate(invoice.invoice_date)}</dd>
          </div>
          <div>
            <dt className="inline text-slate-500">{t("invoices_page.due_date")}: </dt>
            <dd className="inline font-medium text-slate-900">{formatDate(invoice.due_date)}</dd>
          </div>
          <div>
            <dt className="inline text-slate-500">{t("invoices_page.order")}: </dt>
            <dd className="inline font-medium text-slate-900">#{invoice.order_number}</dd>
          </div>
          {invoice.paid_at && (
            <div>
              <dt className="inline text-slate-500">{t("invoices_page.paid_date")}: </dt>
              <dd className="inline font-medium text-slate-900">{formatDateTime(invoice.paid_at)}</dd>
            </div>
          )}
          {invoice.paid_via && (
            <div>
              <dt className="inline text-slate-500">{t("payment_method")}: </dt>
              <dd className="inline font-medium text-slate-900">{t(`pay_method.${invoice.payment_method}`, invoice.payment_method)}</dd>
            </div>
          )}
        </dl>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="px-3 py-2 font-semibold">{t("invoice_print.item")}</th>
            <th className="px-3 py-2 text-right font-semibold">{t("invoice_print.monthly")}</th>
            <th className="px-3 py-2 text-right font-semibold">{t("invoice_print.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr key={`${item.id}-${item.renewal ? "r" : "s"}`} className="border-b border-slate-100">
              <td className="px-3 py-2.5">
                <span className="font-medium text-slate-900">{itemLabel(t, item)}</span>
                <span className="block text-xs text-slate-500">{t(`overview_type.${item.service_type || "unknown"}`)} · #{item.id}</span>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatMoney(item.price_per_month)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(item.total_cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto mt-4 w-full max-w-xs space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-500">{t("invoice_print.subtotal")}</span>
          <span className="tabular-nums">{formatMoney(invoice.subtotal)}</span>
        </div>
        {Number(invoice.discount) > 0 && (
          <div className="flex justify-between">
            <span className="text-slate-500">{t("invoices_page.discount")}</span>
            <span className="tabular-nums text-emerald-600">−{formatMoney(invoice.discount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
          <span>{t("invoice_print.total")}</span>
          <span className="tabular-nums">{formatMoney(invoice.total)}</span>
        </div>
      </div>

      <p className="mt-10 border-t border-slate-200 pt-4 text-center text-xs text-slate-400">{t("invoice_print.footer")}</p>
    </div>
  );
};

/** Ko'rish oynasi + chop etish. Brauzerning "PDF sifatida saqlash" orqali PDF ham olinadi. */
const InvoicePrintModal = ({ invoice, onClose }) => {
  const { t } = useTranslation();
  if (!invoice) return null;
  return (
    <>
      <Modal
        open
        onClose={onClose}
        size="lg"
        title={t("invoice_print.preview_title")}
        description={t("invoice_print.preview_text")}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>{t("Close")}</Button>
            <Button icon={LuPrinter} onClick={() => window.print()}>{t("invoice_print.print")}</Button>
          </>
        }
      >
        <div className="overflow-hidden rounded-xl ring-1 ring-slate-200 dark:ring-slate-700">
          <InvoiceDocument invoice={invoice} />
        </div>
      </Modal>
      {createPortal(
        <div className="invoice-print-root">
          <InvoiceDocument invoice={invoice} />
        </div>,
        document.body
      )}
    </>
  );
};

export default InvoicePrintModal;
