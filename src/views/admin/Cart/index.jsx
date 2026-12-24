import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { LuArrowLeft, LuCreditCard, LuLandmark, LuLock, LuPencil, LuShoppingCart, LuTag, LuTrash2, LuWallet, LuX } from "react-icons/lu";
import { Alert, Badge, Button, Card, CardBody, CardHeader, ChoiceCard, EmptyState, Input, Modal, PageHeader, PageLoader, Select } from "components/ui";
import { serviceIcon } from "views/admin/services";
import { useShell } from "layouts/admin/ShellContext";
import { billingApi, cartApi, catalogApi, formatMoney, getErrorMessage, listFrom, orderApi } from "service/api";

const PAYMENT_METHODS = [
  { value: "balance", icon: LuWallet },
  { value: "click", icon: LuCreditCard },
  { value: "payme", icon: LuCreditCard },
  { value: "bank_transaction", icon: LuLandmark },
];

const itemKind = (item) => {
  const c = item.configs || {};
  if (item.plan_detail?.tariff_kind) return item.plan_detail.tariff_kind;
  if ("domain" in c) return "hosting";
  if ("vps" in c) return "vps";
  if ("colocation" in c) return "colocation";
  return "other";
};

const itemTotal = (item) =>
  item.total_price != null ? Number(item.total_price) : Number(item.configs?.plan_details || 0) * (Number(item.configs?.period_months) || 1);

/** Savatdagi bitta qator: nom, konfiguratsiya, narx va amallar. */
const CartItem = ({ item, onEdit, onDelete, busy }) => {
  const { t } = useTranslation();
  const c = item.configs || {};
  const kind = itemKind(item);
  const Icon = serviceIcon(kind);
  const details = [
    c.domain && { label: t("domain"), value: c.domain },
    c.vps_os?.name && { label: t("operating_system"), value: c.vps_os.name },
    c.addon && { label: t("colocation_addon"), value: c.addon },
  ].filter(Boolean);
  const editable = kind === "hosting" || kind === "colocation";

  return (
    <li className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-start sm:px-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-slate-900 dark:text-white">{c.tariff_name || item.plan_detail?.tariff_name}</h3>
          <Badge tone="gray">{t("duration_period", { count: Number(c.period_months) || 1 })}</Badge>
          {Number(item.plan_detail?.discount) > 0 && <Badge tone="green">−{item.plan_detail.discount}%</Badge>}
        </div>
        {details.length > 0 && (
          <dl className="mt-2 space-y-1 text-sm">
            {details.map((d) => (
              <div key={d.label} className="flex min-w-0 gap-1.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">{d.label}:</dt>
                <dd className="min-w-0 break-all font-medium text-slate-700 dark:text-slate-200">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-3 flex gap-1">
          {editable && (
            <Button variant="ghost" size="xs" icon={LuPencil} onClick={() => onEdit(item)} disabled={busy}>
              {t("edit")}
            </Button>
          )}
          <Button variant="ghost" size="xs" icon={LuTrash2} onClick={() => onDelete(item)} disabled={busy} className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10">
            {t("remove")}
          </Button>
        </div>
      </div>
      <div className="text-left sm:text-right">
        <p className="tabular text-lg font-semibold text-slate-900 dark:text-white">{formatMoney(itemTotal(item))}</p>
        <p className="tabular text-xs text-slate-500 dark:text-slate-400">
          {formatMoney(c.plan_details || 0)} / {t("per_month")}
        </p>
      </div>
    </li>
  );
};

const Cart = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { balance, refresh } = useShell();
  const [items, setItems] = useState([]);
  const [nextUrl, setNextUrl] = useState(null);
  const [addons, setAddons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [method, setMethod] = useState("click");
  const [methodTouched, setMethodTouched] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null); // { code, discount_percent }
  const [couponError, setCouponError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const [editing, setEditing] = useState(null); // { item, domain, addon }
  const [confirm, setConfirm] = useState(null); // { type: "item" | "clear", item }

  /** url berilsa — keyingi sahifa mavjud ro'yxatga qo'shiladi, aks holda birinchi sahifa. */
  const fetchItems = useCallback(async (url) => {
    const { data } = url ? await cartApi.page(url) : await cartApi.items();
    const page = listFrom(data);
    setItems((prev) => (url ? [...prev, ...page.filter((i) => !prev.some((p) => p.id === i.id))] : page));
    setNextUrl(data?.next || null);
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const addonsRes = await catalogApi.colocationAddons().catch(() => ({ data: [] }));
        setAddons(listFrom(addonsRes.data));
        await fetchItems();
      } catch (err) {
        setError(getErrorMessage(err, t("cart_retrieval_error")));
      } finally {
        setLoading(false);
      }
    })();
  }, [t, i18n.resolvedLanguage, fetchItems]);

  const run = async (action, fallback) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      refresh();
    } catch (err) {
      setError(getErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const deleteItem = (item) =>
    run(async () => {
      await cartApi.deleteItem(item.id);
      setItems((list) => list.filter((i) => i.id !== item.id));
    }, t("cart_item_delete_error"));

  const clearCart = () =>
    run(async () => {
      await cartApi.clear();
      setItems([]);
    });

  const saveEdit = () =>
    run(async () => {
      const { item, domain, addon } = editing;
      const configs = { ...item.configs };
      if (itemKind(item) === "colocation") {
        const selected = addons.find((a) => a.name === addon);
        configs.addon = addon || "";
        configs.addon_id = selected?.id;
      } else {
        configs.domain = domain.trim();
      }
      const { data } = await cartApi.updateItem(item.id, { plan: item.plan, configs });
      setItems((list) => list.map((i) => (i.id === item.id ? data : i)));
      setEditing(null);
    }, t("cart_item_update_error"));

  const applyCoupon = async (event) => {
    event.preventDefault();
    const code = coupon.trim();
    setCouponError(null);
    if (!code) return;
    setChecking(true);
    try {
      const { data } = await orderApi.validateCoupon(code);
      setAppliedCoupon(data);
      setCoupon("");
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(getErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  const subtotal = items.reduce((sum, item) => sum + itemTotal(item), 0);
  const discount = appliedCoupon ? Math.round((subtotal * Number(appliedCoupon.discount_percent)) / 100) : 0;
  const total = subtotal - discount;
  const balanceShort = method === "balance" && balance !== null && Number(balance) < total;

  // Foydalanuvchi o'zi tanlamaguncha: balans yetarli bo'lsa — balansdan, aks holda karta orqali
  useEffect(() => {
    if (methodTouched || balance === null) return;
    setMethod(Number(balance) >= total && total > 0 ? "balance" : "click");
  }, [balance, total, methodTouched]);

  /**
   * Bitta atomik so'rov: server savatdan buyurtma, xizmatlar va hisob-faktura yaratadi,
   * narxlarni o'zi hisoblaydi va savatni tozalaydi. Xato bo'lsa hech narsa o'zgarmaydi.
   */
  const checkout = async () => {
    if (!items.length || balanceShort) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const { data: order } = await orderApi.checkout({ payment_method: method, coupon: appliedCoupon?.code || undefined });
      setItems([]);
      refresh();
      const invoiceId = order?.invoice?.id;
      if (invoiceId && method !== "bank_transaction") {
        try {
          const { data } = await billingApi.payInvoice(invoiceId, method);
          // Click/Payme: to'lov sahifasiga (demo rejimda — /demo-pay)
          if (data?.redirect_url) {
            window.location.assign(data.redirect_url);
            return;
          }
          if (method === "balance") {
            toast.success(t("cart_page.paid_from_balance"));
            refresh();
            navigate("/admin/services");
            return;
          }
        } catch (payErr) {
          // Buyurtma yaratilgan: to'lovni hisob-fakturalar sahifasidan qayta urinish mumkin
          toast.error(getErrorMessage(payErr));
        }
      }
      navigate(invoiceId ? "/admin/invoices" : "/admin/my-orders");
    } catch (err) {
      setCheckoutError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;

  if (!items.length) {
    return (
      <>
        <PageHeader title={t("your_shopping_cart")} />
        {error && <Alert tone="danger" className="mb-6">{error}</Alert>}
        <Card>
          <EmptyState
            icon={LuShoppingCart}
            title={t("cart_empty")}
            text={t("cart_page.empty_text")}
            action={<Button to="/admin/order">{t("continue_shopping")}</Button>}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t("your_shopping_cart")}
        description={t("cart_page.items_count", { count: items.length })}
        actions={
          <Button to="/admin/order" variant="secondary" icon={LuArrowLeft}>
            {t("continue_shopping")}
          </Button>
        }
      />

      {error && <Alert tone="danger" className="mb-6" onClose={() => setError(null)}>{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={t("cart_items")}
              actions={
                <Button variant="ghost" size="sm" icon={LuX} onClick={() => setConfirm({ type: "clear" })} disabled={busy}>
                  {t("clear_all")}
                </Button>
              }
            />
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item) => (
                <CartItem
                  key={item.id}
                  item={item}
                  busy={busy}
                  onDelete={(it) => setConfirm({ type: "item", item: it })}
                  onEdit={(it) => setEditing({ item: it, domain: it.configs?.domain || "", addon: it.configs?.addon || "" })}
                />
              ))}
            </ul>
            {nextUrl && (
              <div className="border-t border-slate-100 p-4 text-center dark:border-slate-800">
                <Button variant="ghost" size="sm" onClick={() => run(() => fetchItems(nextUrl), t("cart_retrieval_error"))} loading={busy}>
                  {t("load_more")}
                </Button>
              </div>
            )}
          </Card>

          {total > 0 && (
            <Card>
              <CardHeader title={t("payment_method")} description={t("cart_page.payment_hint")} />
              <CardBody>
                <div className="grid gap-3 sm:grid-cols-2">
                  {PAYMENT_METHODS.map(({ value, icon }) => (
                    <ChoiceCard
                      key={value}
                      selected={method === value}
                      onClick={() => {
                        setMethod(value);
                        setMethodTouched(true);
                      }}
                      icon={icon}
                      title={t(`pay_by_${value}`)}
                      description={value === "balance" && balance !== null ? `${t("nav.balance")}: ${formatMoney(balance)}` : t(`cart_page.method_${value}`)}
                    />
                  ))}
                </div>
                {balanceShort && (
                  <Alert
                    tone="warning"
                    className="mt-4"
                    action={<Button to="/admin/payments" size="sm" variant="secondary" className="shrink-0">{t("dashboard_page.top_up")}</Button>}
                  >
                    {t("cart_page.balance_short", { amount: formatMoney(total - Number(balance)) })}
                  </Alert>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <div>
          <Card className="xl:sticky xl:top-24">
            <CardHeader title={t("order_summary")} />
            <CardBody className="space-y-4">
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">{t("subtotal")}</dt>
                  <dd className="tabular text-slate-900 dark:text-white">{formatMoney(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">{t("installing")}</dt>
                  <dd className="text-emerald-600 dark:text-emerald-400">{t("free")}</dd>
                </div>
                {appliedCoupon && (
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <dt className="flex items-center gap-1.5">
                      <LuTag className="h-3.5 w-3.5" />
                      {appliedCoupon.code} (−{appliedCoupon.discount_percent}%)
                      <button type="button" onClick={() => setAppliedCoupon(null)} className="rounded p-0.5 text-slate-400 hover:text-slate-600" aria-label={t("remove")}>
                        <LuX className="h-3.5 w-3.5" />
                      </button>
                    </dt>
                    <dd className="tabular font-medium">−{formatMoney(discount)}</dd>
                  </div>
                )}
              </dl>

              {!appliedCoupon && (
                <form onSubmit={applyCoupon} className="border-t border-slate-100 pt-4 dark:border-slate-800">
                  <label htmlFor="coupon" className="form-label">{t("have_coupon_code")}</label>
                  <div className="flex gap-2">
                    <Input id="coupon" icon={LuTag} value={coupon} invalid={Boolean(couponError)} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setCouponError(null); }} placeholder={t("enter_coupon_code")} />
                    <Button type="submit" variant="secondary" loading={checking}>{t("apply")}</Button>
                  </div>
                  {couponError && <p className="form-error">{couponError}</p>}
                </form>
              )}

              <div className="flex items-end justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("total")}</span>
                <span className="tabular text-2xl font-semibold text-slate-900 dark:text-white">{total > 0 ? formatMoney(total) : t("free")}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("cart_total_note")}</p>

              {checkoutError && <Alert tone="danger">{checkoutError}</Alert>}
              <Button size="lg" block icon={LuLock} loading={submitting} disabled={balanceShort} onClick={checkout}>
                {t("proceed_to_checkout")}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <LuLock className="h-3 w-3" />
                {t("cart_page.secure_note")}
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Tahrirlash */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={t("edit")}
        description={editing?.item.configs?.tariff_name}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("cancel")}</Button>
            <Button onClick={saveEdit} loading={busy}>{t("save_changes")}</Button>
          </>
        }
      >
        {editing && itemKind(editing.item) === "colocation" ? (
          <>
            <label htmlFor="edit-addon" className="form-label">{t("colocation_addon")}</label>
            <Select id="edit-addon" value={editing.addon} onChange={(e) => setEditing((s) => ({ ...s, addon: e.target.value }))}>
              <option value="">{t("order_page.no_addon")}</option>
              {addons.map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name} (+{formatMoney(a.monthly_price)})
                </option>
              ))}
            </Select>
          </>
        ) : editing ? (
          <>
            <label htmlFor="edit-domain" className="form-label">{t("domain_name")}</label>
            <Input id="edit-domain" value={editing.domain} onChange={(e) => setEditing((s) => ({ ...s, domain: e.target.value }))} placeholder={t("enter_domain")} autoFocus />
          </>
        ) : null}
      </Modal>

      {/* Tasdiqlash */}
      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm?.type === "clear" ? t("cart_page.clear_title") : t("cart_page.remove_title")}
        description={confirm?.type === "clear" ? t("cart_page.clear_text") : t("cart_page.remove_text", { name: confirm?.item?.configs?.tariff_name || "" })}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>{t("cancel")}</Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                const c = confirm;
                setConfirm(null);
                if (c.type === "clear") await clearCart();
                else await deleteItem(c.item);
              }}
            >
              {confirm?.type === "clear" ? t("clear_all") : t("remove")}
            </Button>
          </>
        }
      />
    </>
  );
};

export default Cart;
