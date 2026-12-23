import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { LuBuilding2, LuCheck, LuContact, LuKeyRound, LuPencil, LuPlus, LuShieldCheck, LuUser, LuUserX, LuWallet } from "react-icons/lu";
import { Alert, Badge, Button, Card, CardBody, CardHeader, DetailRow, EmptyState, Field, Input, PageHeader, PageLoader, Select } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { authApi, formatDate, formatMoney, geoApi, getErrorMessage, listFrom, userApi } from "service/api";

const ProfileOverview = () => {
  const { t, i18n } = useTranslation();
  const { refreshUser } = useShell();
  const [saving, setSaving] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [profile, setProfile] = useState(null);
  const [balance, setBalance] = useState(null);
  const [countries, setCountries] = useState([]);
  const [cities, setCities] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    surname: "",
    email: "",
    phone_1: "",
    address_1: "",
    country: "",
    city_region: "",
    district: "",
    zip_code: "",
    gender: "",
    currency: "",
    individual: {
      birthdate: "",
      JShShIR: "",
      passport_seria: "",
      passport_number: "",
      given_by: "",
      passport_expire_date: "",
    },
  });
  const [changedFields, setChangedFields] = useState({});

  // Davlat → viloyat → tuman kaskadi (FE-07): har bir daraja alohida yuklanadi
  const loadRegions = useCallback(async (countryId) => {
    if (!countryId || isNaN(countryId)) {
      setCities([]);
      return;
    }
    try {
      const { data } = await geoApi.regions(countryId);
      setCities(listFrom(data));
    } catch (err) {
      setCities([]);
      toast.error(getErrorMessage(err, t("error_city_district_fetch")));
    }
  }, [t]);

  const loadDistricts = useCallback(async (regionId) => {
    if (!regionId || isNaN(regionId)) {
      setDistricts([]);
      return;
    }
    try {
      const { data } = await geoApi.region(regionId);
      setDistricts(Array.isArray(data?.districts) ? data.districts : []);
    } catch (err) {
      setDistricts([]);
      toast.error(getErrorMessage(err, t("error_city_district_fetch")));
    }
  }, [t]);

  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [countriesResponse, profileResponse, balanceResponse] = await Promise.all([
        geoApi.countries().catch(() => ({ data: { results: [] } })),
        userApi.profile(),
        userApi.balance().catch(() => ({ data: {} })),
      ]);

      setCountries(listFrom(countriesResponse.data));

      if (!profileResponse.data || typeof profileResponse.data !== "object") {
        throw new Error(t("error_invalid_profile_format"));
      }

      setProfile(profileResponse.data);
      setFormData({
        first_name: profileResponse.data.first_name || "",
        last_name: profileResponse.data.last_name || "",
        surname: profileResponse.data.surname || "",
        email: profileResponse.data.email || "",
        phone_1: profileResponse.data.phone_1 || "",
        address_1: profileResponse.data.address_1 || "",
        country: profileResponse.data.country || "",
        city_region: profileResponse.data.city_region || "",
        district: profileResponse.data.district || "",
        zip_code: profileResponse.data.zip_code || "",
        gender: profileResponse.data.gender || "",
        currency: profileResponse.data.currency || "",
        individual: {
          birthdate: profileResponse.data.individual?.birthdate || "",
          JShShIR: profileResponse.data.individual?.JShShIR || "",
          passport_seria: profileResponse.data.individual?.passport_seria || "",
          passport_number: profileResponse.data.individual?.passport_number || "",
          given_by: profileResponse.data.individual?.given_by || "",
          passport_expire_date: profileResponse.data.individual?.passport_expire_date || "",
        },
      });
      setChangedFields({});
      setBalance(balanceResponse.data);
    } catch (err) {
      // 401 — klient tokenni o'zi yangilaydi, bo'lmasa kirish sahifasiga yuboradi
      const errorMessage = getErrorMessage(err, t("error_data_fetch"));
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
    // Til o'zgarsa profil (davlat/viloyat nomlari) shu tilda qayta yuklanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, i18n.language]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    loadRegions(formData.country);
  }, [formData.country, loadRegions]);

  useEffect(() => {
    loadDistricts(formData.city_region);
  }, [formData.city_region, loadDistricts]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name.startsWith("individual.")) {
      const field = name.split(".")[1];
      setFormData((prev) => ({
        ...prev,
        individual: { ...prev.individual, [field]: value },
      }));
      setChangedFields((prev) => ({ ...prev, [`individual.${field}`]: value }));
      return;
    }

    // Yuqori daraja o'zgarsa, quyi darajalar tozalanadi (eski tuman boshqa viloyatga tegishli bo'lmasin)
    const resets =
      name === "country"
        ? { city_region: "", district: "" }
        : name === "city_region"
          ? { district: "" }
          : {};
    setFormData((prev) => ({ ...prev, [name]: value, ...resets }));
    setChangedFields((prev) => {
      const next = { ...prev, [name]: value };
      Object.keys(resets).forEach((key) => {
        next[key] = null;
      });
      return next;
    });
  };

  const handleUpdateProfile = async (event) => {
    event?.preventDefault();
    try {
      // Faqat o'zgartirilgan maydonlar yuboriladi; "individual.x" kalitlari ichma-ich obyektga yig'iladi:
      // { individual: { birthdate, ... } } — REST uchun standart shakl (FE-09)
      const data = {};
      Object.entries(changedFields).forEach(([key, value]) => {
        if (key.startsWith("individual.")) {
          data.individual = { ...(data.individual || {}), [key.slice("individual.".length)]: value };
        } else {
          data[key] = value;
        }
      });

      // Majburiy maydonlarni tekshirish
      if (!formData.first_name || !formData.last_name || !formData.surname || !formData.email || !formData.phone_1) {
        toast.error(t("error_required_fields"));
        return;
      }
      if (profile.user_type === "I" && (!formData.individual.birthdate || !formData.individual.JShShIR)) {
        toast.error(t("error_individual_fields"));
        return;
      }

      setSaving(true);
      const response = await userApi.updateProfile(data);
      setProfile(response.data);
      setEditMode(false);
      setChangedFields({});
      refreshUser();
      toast.success(t("profile_page.saved"));
    } catch (err) {
      toast.error(getErrorMessage(err, t("error_update_profile")));
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = () => {
    setEditMode(false);
    fetchInitialData();
  };

  const sendPasswordReset = async () => {
    try {
      await authApi.sendResetPasswordEmail(profile.email);
      localStorage.setItem("reset-email", profile.email);
      setResetSent(true);
    } catch (err) {
      toast.error(getErrorMessage(err, t("auth.err_reset_send")));
    }
  };

  const getCountryName = (id) => countries.find((c) => c.id === parseInt(id))?.name || t("unknown");
  const getCityName = (id) => cities.find((c) => c.id === parseInt(id))?.name || t("unknown");
  const getDistrictName = (id) => districts.find((d) => d.id === parseInt(id))?.name || t("unknown");

  if (loading) return <PageLoader />;

  if (error || !profile) {
    return (
      <Card>
        <EmptyState
          icon={LuUserX}
          title={t("error_status")}
          text={error}
          action={<Button variant="secondary" onClick={() => window.location.reload()}>{t("retry_button")}</Button>}
        />
      </Card>
    );
  }

  const fullName = [profile.last_name, profile.first_name, profile.surname].filter(Boolean).join(" ");
  const legal = profile.user_type === "L";
  const ind = profile.individual || {};
  const le = profile.legal_entity || {};
  const value = (v) => v || <span className="font-normal text-slate-400">{t("unknown")}</span>;
  const input = (name, extra = {}) => ({ id: name, name, value: name.startsWith("individual.") ? formData.individual[name.split(".")[1]] || "" : formData[name] || "", onChange: handleInputChange, ...extra });
  const geoSelect = (name, options, placeholder, disabled) => (
    <Select {...input(name)} disabled={disabled}>
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
    </Select>
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("profile_page.subtitle")} />

      {/* Profil sarlavhasi */}
      <Card className="mb-6 overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-logo via-brand-800 to-brand-600" />
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <span className="-mt-10 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-logo text-3xl font-semibold text-white ring-4 ring-white dark:ring-slate-900">
              {(profile.first_name || profile.email || "?").charAt(0).toUpperCase()}
            </span>
            <div>
              <h2 className="text-xl font-semibold">{fullName || profile.email}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{profile.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={legal ? "violet" : "brand"}>{legal ? t("auth.legal_entity") : t("auth.individual")}</Badge>
            {balance && (
              <Badge tone="green">
                {t("nav.balance")}: {formatMoney(balance.balance || 0)}
              </Badge>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title={t("profile_section")}
              description={t("profile_page.personal_hint")}
              icon={LuUser}
              actions={!editMode && <Button variant="secondary" size="sm" icon={LuPencil} onClick={() => setEditMode(true)}>{t("edit_button")}</Button>}
            />
            {editMode ? (
              <form onSubmit={handleUpdateProfile}>
                <CardBody className="space-y-6">
                  <div className="grid gap-5 sm:grid-cols-3">
                    <Field label={t("last_name")} htmlFor="last_name" required><Input {...input("last_name")} /></Field>
                    <Field label={t("first_name")} htmlFor="first_name" required><Input {...input("first_name")} /></Field>
                    <Field label={t("surname")} htmlFor="surname" required><Input {...input("surname")} /></Field>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={t("email")} htmlFor="email" hint={t("profile_page.email_locked")}><Input {...input("email")} type="email" disabled /></Field>
                    <Field label={t("phone_1")} htmlFor="phone_1" required><Input {...input("phone_1")} type="tel" /></Field>
                    <Field label={t("gender")} htmlFor="gender">
                      <Select {...input("gender")}>
                        <option value="">{t("gender_placeholder")}</option>
                        <option value="M">{t("gender_male")}</option>
                        <option value="F">{t("gender_female")}</option>
                      </Select>
                    </Field>
                    {!legal && <Field label={t("birthdate")} htmlFor="individual.birthdate" required><Input {...input("individual.birthdate")} type="date" /></Field>}
                  </div>
                  <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
                    <p className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">{t("profile_page.address")}</p>
                    <div className="grid gap-5 sm:grid-cols-3">
                      <Field label={t("country")} htmlFor="country">{geoSelect("country", countries, t("country_placeholder"))}</Field>
                      <Field label={t("city_region")} htmlFor="city_region">{geoSelect("city_region", cities, t("city_region_placeholder"), !formData.country)}</Field>
                      <Field label={t("district")} htmlFor="district">{geoSelect("district", districts, t("district_placeholder"), !formData.city_region)}</Field>
                    </div>
                    <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_160px]">
                      <Field label={t("address_1")} htmlFor="address_1"><Input {...input("address_1")} /></Field>
                      <Field label={t("zip_code")} htmlFor="zip_code"><Input {...input("zip_code")} /></Field>
                    </div>
                  </div>
                  {!legal && (
                    <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
                      <p className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">{t("profile_page.documents")}</p>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <Field label={t("JShShIR")} htmlFor="individual.JShShIR" required><Input {...input("individual.JShShIR")} inputMode="numeric" maxLength={14} className="tabular" /></Field>
                        <div className="grid grid-cols-[90px_1fr] gap-3">
                          <Field label={t("passport_seria")} htmlFor="individual.passport_seria"><Input {...input("individual.passport_seria")} maxLength={2} className="uppercase" /></Field>
                          <Field label={t("passport_number")} htmlFor="individual.passport_number"><Input {...input("individual.passport_number")} inputMode="numeric" maxLength={7} className="tabular" /></Field>
                        </div>
                        <Field label={t("given_by")} htmlFor="individual.given_by"><Input {...input("individual.given_by")} /></Field>
                        <Field label={t("passport_expire_date")} htmlFor="individual.passport_expire_date"><Input {...input("individual.passport_expire_date")} type="date" /></Field>
                      </div>
                    </div>
                  )}
                </CardBody>
                <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
                  <Button variant="secondary" onClick={cancelEdit}>{t("cancel_button")}</Button>
                  <Button type="submit" icon={LuCheck} loading={saving}>{t("update_button")}</Button>
                </div>
              </form>
            ) : (
              <CardBody className="py-2">
                <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                  <DetailRow label={t("profile_page.full_name")}>{value(fullName)}</DetailRow>
                  <DetailRow label={t("email")}>{value(profile.email)}</DetailRow>
                  <DetailRow label={t("phone_1")}>{value(profile.phone_1)}</DetailRow>
                  <DetailRow label={t("gender")}>{profile.gender === "M" ? t("gender_male") : profile.gender === "F" ? t("gender_female") : value(null)}</DetailRow>
                  {!legal && <DetailRow label={t("birthdate")}>{ind.birthdate ? formatDate(ind.birthdate) : value(null)}</DetailRow>}
                  <DetailRow label={t("profile_page.address")}>
                    {[profile.address_1, getDistrictName(profile.district), getCityName(profile.city_region), getCountryName(profile.country)].filter((x) => x && x !== t("unknown")).join(", ") || value(null)}
                  </DetailRow>
                  <DetailRow label={t("zip_code")}>{value(profile.zip_code)}</DetailRow>
                </dl>
              </CardBody>
            )}
          </Card>

          {!editMode && (
            <Card>
              <CardHeader title={legal ? t("profile_page.company") : t("profile_page.documents")} icon={legal ? LuBuilding2 : LuContact} />
              <CardBody className="py-2">
                <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                  {legal ? (
                    <>
                      <DetailRow label={t("company_name")}>{value(le.company_name)}</DetailRow>
                      <DetailRow label={t("bank_name")}>{value(le.bank_name)}</DetailRow>
                      <DetailRow label={t("account_number")}><span className="tabular">{value(le.account_number)}</span></DetailRow>
                      <DetailRow label={t("INN")}><span className="tabular">{value(le.INN)}</span></DetailRow>
                      <DetailRow label={t("MFO")}><span className="tabular">{value(le.MFO)}</span></DetailRow>
                      <DetailRow label={t("OKED")}><span className="tabular">{value(le.OKED)}</span></DetailRow>
                    </>
                  ) : (
                    <>
                      <DetailRow label={t("JShShIR")}><span className="tabular">{value(ind.JShShIR)}</span></DetailRow>
                      <DetailRow label={`${t("passport_seria")} / ${t("passport_number")}`}><span className="tabular">{value([ind.passport_seria, ind.passport_number].filter(Boolean).join(" "))}</span></DetailRow>
                      <DetailRow label={t("given_by")}>{value(ind.given_by)}</DetailRow>
                      <DetailRow label={t("passport_expire_date")}>{ind.passport_expire_date ? formatDate(ind.passport_expire_date) : value(null)}</DetailRow>
                    </>
                  )}
                </dl>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t("balance_section")} icon={LuWallet} />
            <CardBody>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("current_balance")}</p>
              <p className="tabular mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{formatMoney(balance?.balance || 0)}</p>
              <Button to="/admin/payments" variant="secondary" block className="mt-4" icon={LuPlus}>{t("dashboard_page.top_up")}</Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("profile_page.security")} icon={LuShieldCheck} />
            <CardBody className="space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("profile_page.password_hint")}</p>
              {resetSent ? (
                <Alert tone="success">{t("auth.check_email")}</Alert>
              ) : (
                <Button variant="secondary" block icon={LuKeyRound} onClick={sendPasswordReset}>{t("profile_page.change_password")}</Button>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
};

export default ProfileOverview;
