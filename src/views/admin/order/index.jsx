import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { LuArrowLeft, LuCheck, LuServerCrash, LuShoppingCart, LuStar } from "react-icons/lu";
import { Alert, Badge, Button, Card, CardBody, CardHeader, ChoiceCard, cn, EmptyState, Field, Input, PageHeader, PageLoader, Select, Tabs } from "components/ui";
import { serviceIcon } from "views/admin/services";
import { useShell } from "layouts/admin/ShellContext";
import { cartApi, catalogApi, formatMoney, getErrorMessage, listFrom } from "service/api";

/** Tarif turi: backend `kind` maydoni, bo'lmasa (eski API) nomidan taxmin qilinadi. */
const tariffKind = (tariff) => {
  if (!tariff) return null;
  if (tariff.kind) return tariff.kind === "vds" ? "vps" : tariff.kind;
  const name = (tariff.name || "").toLowerCase();
  if (name.includes("host")) return "hosting";
  if (name.includes("vps") || name.includes("vds")) return "vps";
  if (name.includes("colocation")) return "colocation";
  return "other";
};

const splitLines = (text) => (text ? text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : []);
const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;

/* ------------------------------ Katalog ------------------------------ */

const TariffCard = ({ tariff, featured, onSelect }) => {
  const { t } = useTranslation();
  const Icon = serviceIcon(tariff.kind);
  const features = splitLines(tariff.properties);
  return (
    <div
      className={cn(
        "relative flex flex-col rounded-2xl border bg-white p-6 transition dark:bg-slate-900",
        featured ? "border-brand-500 shadow-pop ring-1 ring-brand-500" : "border-slate-200 shadow-card hover:border-slate-300 hover:shadow-pop dark:border-slate-800 dark:hover:border-slate-700"
      )}
    >
      {featured && (
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow-sm">
          <LuStar className="h-3 w-3" />
          {t("order_page.popular")}
        </span>
      )}
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
          <Icon className="h-5 w-5" />
        </span>
        <h3 className="text-lg font-semibold">{tariff.name}</h3>
      </div>
      {tariff.description && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{tariff.description}</p>}
      <div className="mt-5">
        {tariff.starting_price ? (
          <>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("order_page.from")}</p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="tabular text-[28px] font-semibold leading-none text-slate-900 dark:text-white">{formatMoney(tariff.starting_price)}</span>
              <span className="text-sm text-slate-500 dark:text-slate-400">/ {t("per_month")}</span>
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-500">{t("no_plans_found")}</p>
        )}
      </div>
      {features.length > 0 && (
        <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 dark:border-slate-800">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-300">
              <LuCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              {feature}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-6">
        <Button block variant={featured ? "primary" : "secondary"} onClick={onSelect}>
          {t("select_plan")}
        </Button>
      </div>
    </div>
  );
};

const Catalog = ({ services }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [active, setActive] = useState(services[0]?.id);
  const service = services.find((s) => s.id === active) || services[0];
  const tariffs = useMemo(() => service?.tariffs || [], [service]);
  // "Mashhur" — 3+ tarif bo'lsa o'rtadagisi (odatda eng ko'p tanlanadigan)
  const featuredId = tariffs.length >= 3 ? tariffs[Math.floor(tariffs.length / 2)]?.id : null;

  return (
    <>
      <PageHeader title={t("service_offerings")} description={t("choose_from_our_wide_range_of_services")} />
      {services.length > 1 && (
        <Tabs className="mb-6" tabs={services.map((s) => ({ value: s.id, label: s.name }))} value={service?.id} onChange={setActive} />
      )}
      {service?.description && <p className="mb-6 text-slate-500 dark:text-slate-400">{service.description}</p>}
      {tariffs.length ? (
        <div className="grid gap-6 pt-3 md:grid-cols-2 xl:grid-cols-3">
          {tariffs.map((tariff) => (
            <TariffCard key={tariff.id} tariff={tariff} featured={tariff.id === featuredId} onSelect={() => navigate(`/admin/order/${encodeURIComponent(tariff.name)}`)} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={LuServerCrash} title={t("no_tariffs_found")} text={t("try_again_later")} />
        </Card>
      )}
    </>
  );
};

/* ---------------------------- Konfigurator ---------------------------- */

const Configurator = ({ tariff, operatingSystems, addons }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { refresh } = useShell();
  const kind = tariffKind(tariff);
  const plans = tariff.plans || [];
  const [planId, setPlanId] = useState(plans[0]?.id);
  const [domain, setDomain] = useState({ name: "", zone: ".uz" });
  const [osId, setOsId] = useState(operatingSystems[0]?.id || "");
  const [addonId, setAddonId] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // OS ro'yxati tarifdan keyin kelishi mumkin — kelganda birinchisini tanlaymiz
  useEffect(() => {
    if (!osId && operatingSystems.length) setOsId(operatingSystems[0].id);
  }, [osId, operatingSystems]);

  const plan = plans.find((p) => p.id === planId) || plans[0];
  const features = splitLines(tariff.properties);
  const os = operatingSystems.find((o) => String(o.id) === String(osId));
  const addon = addons.find((a) => String(a.id) === String(addonId));
  const extrasMonthly = Number(os?.monthly_price || 0) + Number(addon?.monthly_price || 0);
  const monthly = Number(plan?.discounted_monthly_price || 0) + extrasMonthly;
  const months = plan?.period_months || 1;
  const savings = (Number(plan?.monthly_price || 0) - Number(plan?.discounted_monthly_price || 0)) * months;
  const Icon = serviceIcon(kind);

  const addToCart = async () => {
    const e = {};
    if (!plan) e.plan = t("missing_details");
    if (kind === "hosting" && !DOMAIN_RE.test(domain.name)) e.domain = t("domain_required");
    if (kind === "vps" && !os) e.os = t("os_required");
    setErrors(e);
    if (Object.keys(e).length) return;

    // Narx YUBORILMAYDI — uni server hisoblaydi va `configs.plan_details` da qaytaradi.
    const payload = { plan: plan.id, configs: {} };
    if (kind === "colocation") {
      payload.configs.colocation = tariff.name;
      if (addon) Object.assign(payload.configs, { addon: addon.name, addon_id: addon.id });
    } else if (kind === "hosting") {
      payload.configs.domain = `${domain.name.toLowerCase()}${domain.zone}`;
    } else if (kind === "vps") {
      Object.assign(payload.configs, { vps: tariff.name, os_id: os.id });
    } else {
      payload.configs.type = tariff.name;
    }

    setSaving(true);
    setError(null);
    try {
      await cartApi.addItem(payload);
      refresh();
      navigate("/admin/cart");
    } catch (err) {
      setError(getErrorMessage(err, t("cart_item_creation_error")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button to="/admin/order" variant="ghost" size="sm" icon={LuArrowLeft} className="-ml-2 mb-4">
        {t("go_back")}
      </Button>
      <PageHeader eyebrow={tariff.service_name} title={tariff.name} description={tariff.description || t("no_description")} />

      {error && <Alert tone="danger" className="mb-6" onClose={() => setError(null)}>{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("order_page.billing_period")} description={t("order_page.billing_period_hint")} />
            <CardBody>
              {plans.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {plans.map((p) => (
                    <ChoiceCard
                      key={p.id}
                      selected={p.id === plan?.id}
                      onClick={() => setPlanId(p.id)}
                      title={t("duration_period", { count: p.period_months })}
                      description={`${formatMoney(p.discounted_monthly_price)} / ${t("per_month")}`}
                      aside={Number(p.discount) > 0 ? <Badge tone="green">−{p.discount}%</Badge> : null}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">{t("no_plans_found")}</p>
              )}
              {errors.plan && <p className="form-error mt-2">{errors.plan}</p>}
            </CardBody>
          </Card>

          {kind !== "other" && (
            <Card>
              <CardHeader title={t("configuration")} />
              <CardBody className="space-y-5">
                {kind === "hosting" && (
                  <Field label={t("domain_configuration")} htmlFor="domain" error={errors.domain} hint={t("order_page.domain_hint")} required>
                    <div className="flex">
                      <Input
                        id="domain"
                        value={domain.name}
                        invalid={Boolean(errors.domain)}
                        onChange={(e) => setDomain((d) => ({ ...d, name: e.target.value.trim() }))}
                        placeholder={t("enter_domain_name")}
                        className="rounded-r-none"
                      />
                      <Select value={domain.zone} onChange={(e) => setDomain((d) => ({ ...d, zone: e.target.value }))} className="w-28 rounded-l-none border-l-0" aria-label="zone">
                        {[".uz", ".com", ".net", ".org", ".io"].map((z) => (
                          <option key={z} value={z}>{z}</option>
                        ))}
                      </Select>
                    </div>
                  </Field>
                )}
                {kind === "vps" && (
                  <Field label={t("operating_system")} htmlFor="os" error={errors.os} required>
                    <Select id="os" value={osId} invalid={Boolean(errors.os)} onChange={(e) => setOsId(e.target.value)}>
                      <option value="" disabled>{t("select_os")}</option>
                      {operatingSystems.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                          {Number(o.monthly_price) > 0 ? ` (+${formatMoney(o.monthly_price)})` : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {kind === "colocation" && (
                  <Field label={t("colocation_addons")} htmlFor="addon" hint={t("order_page.optional")}>
                    <Select id="addon" value={addonId} onChange={(e) => setAddonId(e.target.value)}>
                      <option value="">{t("order_page.no_addon")}</option>
                      {addons.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                          {Number(a.monthly_price) > 0 ? ` (+${formatMoney(a.monthly_price)})` : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </CardBody>
            </Card>
          )}

          {features.length > 0 && (
            <Card>
              <CardHeader title={t("features")} />
              <CardBody>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        <LuCheck className="h-3 w-3" />
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>

        {/* Buyurtma xulosasi */}
        <div>
          <Card className="xl:sticky xl:top-24">
            <CardHeader title={t("order_summary")} />
            <CardBody className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{tariff.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t("duration_period", { count: months })}</p>
                </div>
              </div>
              <dl className="space-y-2.5 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">{t("order_page.base_price")}</dt>
                  <dd className="tabular text-slate-900 dark:text-white">{formatMoney(plan?.discounted_monthly_price || 0)}</dd>
                </div>
                {extrasMonthly > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">{t("order_page.extras")}</dt>
                    <dd className="tabular text-slate-900 dark:text-white">+{formatMoney(extrasMonthly)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">{t("order_page.period")}</dt>
                  <dd className="tabular text-slate-900 dark:text-white">× {months}</dd>
                </div>
                {savings > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <dt>{t("order_page.savings")}</dt>
                    <dd className="tabular font-medium">−{formatMoney(savings)}</dd>
                  </div>
                )}
              </dl>
              <div className="flex items-end justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("total")}</span>
                <span className="tabular text-2xl font-semibold text-slate-900 dark:text-white">{formatMoney(monthly * months)}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("order_page.final_price_note")}</p>
              <Button size="lg" block icon={LuShoppingCart} loading={saving} onClick={addToCart} disabled={!plans.length}>
                {t("add_to_cart")}
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
};

/* ------------------------------ Sahifa ------------------------------ */

const Order = () => {
  const { t, i18n } = useTranslation();
  const { orderId } = useParams();
  const tariffName = orderId ? decodeURIComponent(orderId) : null;
  const [catalog, setCatalog] = useState({ services: [], operatingSystems: [], addons: [] });
  const [tariff, setTariff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      catalogApi.services(),
      catalogApi.colocationAddons().catch(() => ({ data: [] })),
      catalogApi.operatingSystems().catch(() => ({ data: [] })),
    ])
      .then(([services, addons, os]) => {
        if (cancelled) return;
        setCatalog({ services: listFrom(services.data), addons: listFrom(addons.data), operatingSystems: listFrom(os.data) });
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err, t("data_retrieval_error"))))
      .finally(() => !cancelled && !tariffName && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [i18n.resolvedLanguage, t, tariffName]);

  useEffect(() => {
    if (!tariffName) {
      setTariff(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    catalogApi
      .tariff(tariffName)
      .then(({ data }) => !cancelled && setTariff(data))
      .catch((err) => !cancelled && setError(getErrorMessage(err, t("tariff_details_error"))))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tariffName, i18n.resolvedLanguage, t]);

  if (loading) return <PageLoader />;

  if (error) {
    return (
      <Card>
        <EmptyState
          icon={LuServerCrash}
          title={t("error_status")}
          text={error}
          action={<Button variant="secondary" onClick={() => window.location.reload()}>{t("retry")}</Button>}
        />
      </Card>
    );
  }

  if (tariffName && tariff) {
    return <Configurator key={tariff.id} tariff={tariff} operatingSystems={catalog.operatingSystems} addons={catalog.addons} />;
  }

  if (!catalog.services.length) {
    return (
      <Card>
        <EmptyState icon={LuServerCrash} title={t("no_services_found")} text={t("try_again_later")} />
      </Card>
    );
  }

  return <Catalog services={catalog.services} />;
};

export default Order;
