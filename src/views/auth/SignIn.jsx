import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import {
  LuArrowLeft,
  LuArrowRight,
  LuBuilding2,
  LuCheck,
  LuEye,
  LuEyeOff,
  LuFlaskConical,
  LuLock,
  LuMail,
  LuUser,
} from "react-icons/lu";
import AuthShell from "layouts/auth/AuthShell";
import { Button, Checkbox, ChoiceCard, cn, Field, Input, Modal, Select } from "components/ui";
import { authApi, geoApi, getErrorMessage, listFrom } from "service/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Portfolio demo akkaunti (landingda ochiq ko'rsatiladi). Bo'sh bo'lsa — demo bloki yashirin.
const DEMO = { email: process.env.REACT_APP_DEMO_EMAIL || "", password: process.env.REACT_APP_DEMO_PASSWORD || "" };
const DEMO_ENABLED = Boolean(DEMO.email && DEMO.password);
// Landing "Demo kabinetga kirish" tugmasi ?demo=1 bilan keladi: parol URL'da emas, shu yerdagi sozlamadan olinadi
const CAME_FOR_DEMO = DEMO_ENABLED && new URLSearchParams(window.location.search).get("demo") === "1";

const EMPTY_FORM = {
  email: "",
  password: "",
  repeatPassword: "",
  userType: "I",
  firstName: "",
  lastName: "",
  surname: "",
  birthdate: "",
  jshshir: "",
  passportSeria: "",
  passportNumber: "",
  givenBy: "",
  passportExpireDate: "",
  country: "",
  cityRegion: "",
  district: "",
  address1: "",
  phone1: "",
  zipCode: "",
  companyName: "",
  bankName: "",
  accountNumber: "",
  inn: "",
  mfo: "",
  oked: "",
  keepLoggedIn: false,
};

// Faqat raqam qabul qiladigan maydonlar (telefon, JShShIR, INN ...)
const DIGIT_FIELDS = new Set(["phone1", "jshshir", "passportNumber", "accountNumber", "inn", "mfo", "oked", "zipCode"]);

const PasswordInput = ({ invalid, ...props }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <LuLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input {...props} type={visible ? "text" : "password"} className={cn("form-input pl-10 pr-11", invalid && "form-input-error")} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
        aria-label={visible ? t("auth.hide_password") : t("auth.show_password")}
      >
        {visible ? <LuEyeOff className="h-4 w-4" /> : <LuEye className="h-4 w-4" />}
      </button>
    </div>
  );
};

/** Ro'yxatdan o'tish bosqichlari ko'rsatkichi. */
const Stepper = ({ steps, current }) => (
  <ol className="mb-8 flex items-center gap-2">
    {steps.map((label, index) => {
      const done = index < current;
      const active = index === current;
      return (
        <li key={label} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition",
              done && "bg-brand-600 text-white",
              active && "bg-brand-50 text-brand-700 ring-2 ring-brand-600 dark:bg-brand-500/10 dark:text-brand-300",
              !done && !active && "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            )}
          >
            {done ? <LuCheck className="h-3.5 w-3.5" /> : index + 1}
          </span>
          <span className={cn("hidden text-sm font-medium sm:block", active ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400")}>{label}</span>
          {index < steps.length - 1 && <span className={cn("h-px flex-1", done ? "bg-brand-600" : "bg-slate-200 dark:bg-slate-800")} />}
        </li>
      );
    })}
  </ol>
);

export default function SignIn() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Landingdagi "Ro'yxatdan o'tish" tugmasi ?mode=register bilan keladi
  const [mode, setMode] = useState(() =>
    !CAME_FOR_DEMO && new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login"
  ); // login | register
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() =>
    CAME_FOR_DEMO ? { ...EMPTY_FORM, email: DEMO.email, password: DEMO.password } : EMPTY_FORM
  );
  const [demoLoading, setDemoLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [countries, setCountries] = useState([]);
  const [regions, setRegions] = useState([]);
  const [districts, setDistricts] = useState([]);

  const isLogin = mode === "login";
  const steps = [t("auth.step_account"), t("auth.step_personal"), t("auth.step_documents")];

  // Davlatlar faqat ro'yxatdan o'tish ochilganda kerak
  useEffect(() => {
    if (isLogin || countries.length) return;
    geoApi
      .countries()
      .then(({ data }) => setCountries(listFrom(data)))
      .catch((err) => toast.error(getErrorMessage(err, t("auth.err_countries"))));
  }, [isLogin, countries.length, t]);

  // Davlat → viloyatlar → tumanlar
  useEffect(() => {
    if (!form.country) return setRegions([]);
    geoApi
      .regions(form.country)
      .then(({ data }) => setRegions(listFrom(data)))
      .catch((err) => {
        setRegions([]);
        toast.error(getErrorMessage(err, t("auth.err_regions")));
      });
  }, [form.country, t]);

  useEffect(() => {
    if (!form.cityRegion) return setDistricts([]);
    geoApi
      .region(form.cityRegion)
      .then(({ data }) => setDistricts(data?.districts || []))
      .catch((err) => {
        setDistricts([]);
        toast.error(getErrorMessage(err, t("auth.err_districts")));
      });
  }, [form.cityRegion, t]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let next = type === "checkbox" ? checked : value;
    if (DIGIT_FIELDS.has(name)) next = value.replace(/\D/g, "");
    if (name === "passportSeria") next = value.toUpperCase().replace(/[^A-Z]/g, "");
    const resets = name === "country" ? { cityRegion: "", district: "" } : name === "cityRegion" ? { district: "" } : {};
    setForm((prev) => ({ ...prev, ...resets, [name]: next }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  /** Joriy bosqich maydonlarini tekshiradi; xatolar maydon ostida ko'rsatiladi. */
  const validate = () => {
    const f = form;
    const e = {};
    if (isLogin) {
      if (!EMAIL_RE.test(f.email)) e.email = t("auth.v_email");
      if (!f.password) e.password = t("auth.v_password");
    } else if (step === 0) {
      if (!EMAIL_RE.test(f.email)) e.email = t("auth.v_email");
      if (!f.password) e.password = t("auth.v_password");
      else if (f.password.length < 8) e.password = t("auth.v_password_len");
      if (f.password && f.password !== f.repeatPassword) e.repeatPassword = t("auth.v_password_match");
    } else if (step === 1) {
      if (!f.lastName) e.lastName = t("auth.v_last_name");
      if (!f.firstName) e.firstName = t("auth.v_first_name");
      if (!f.surname) e.surname = t("auth.v_surname");
      if (f.userType === "I" && !f.birthdate) e.birthdate = t("auth.v_birthdate");
      if (!/^\d{9}$/.test(f.phone1)) e.phone1 = t("auth.v_phone");
      if (!f.country) e.country = t("auth.v_country");
      if (!f.cityRegion) e.cityRegion = t("auth.v_region");
      if (!f.district) e.district = t("auth.v_district");
      if (!f.address1) e.address1 = t("auth.v_address");
      if (!f.zipCode) e.zipCode = t("auth.v_zip");
    } else if (f.userType === "I") {
      if (!/^\d{14}$/.test(f.jshshir)) e.jshshir = t("auth.v_jshshir");
      if (!/^[A-Z]{2}$/.test(f.passportSeria)) e.passportSeria = t("auth.v_passport_seria");
      if (!/^\d{7}$/.test(f.passportNumber)) e.passportNumber = t("auth.v_passport_number");
      if (!f.givenBy) e.givenBy = t("auth.v_given_by");
      if (!f.passportExpireDate) e.passportExpireDate = t("auth.v_passport_expire");
    } else {
      if (!f.companyName) e.companyName = t("auth.v_company");
      if (!f.bankName) e.bankName = t("auth.v_bank");
      if (!/^\d{20}$/.test(f.accountNumber)) e.accountNumber = t("auth.v_account");
      if (!/^\d{9}$/.test(f.inn)) e.inn = t("auth.v_inn");
      if (!/^\d{5}$/.test(f.mfo)) e.mfo = t("auth.v_mfo");
      if (!/^\d{5}$/.test(f.oked)) e.oked = t("auth.v_oked");
    }
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) document.getElementById(first)?.focus();
    return !first;
  };

  const register = async () => {
    // Raqamli identifikatorlar SATR sifatida yuboriladi (boshidagi nollar saqlanadi)
    const payload = {
      email: form.email.trim(),
      password: form.password,
      user_type: form.userType,
      first_name: form.firstName,
      last_name: form.lastName,
      surname: form.surname,
      country: form.country,
      city_region: form.cityRegion,
      district: form.district,
      address_1: form.address1,
      phone_1: `+998${form.phone1}`,
      zip_code: form.zipCode,
    };
    if (form.userType === "I") {
      payload.individual_data = {
        birthdate: form.birthdate,
        JShShIR: form.jshshir,
        passport_seria: form.passportSeria,
        passport_number: String(form.passportNumber),
        given_by: form.givenBy,
        passport_expire_date: form.passportExpireDate,
      };
    } else {
      payload.legal_entity_data = {
        company_name: form.companyName,
        bank_name: form.bankName,
        account_number: form.accountNumber,
        INN: form.inn,
        MFO: form.mfo,
        OKED: form.oked,
      };
    }
    await authApi.register(payload);
    await authApi.login(payload.email, form.password);
    toast.success(t("auth.register_success"));
    navigate("/admin/default");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validate()) return;
    if (!isLogin && step < steps.length - 1) {
      setStep((s) => s + 1);
      return;
    }
    setSubmitting(true);
    try {
      if (isLogin) {
        await authApi.login(form.email.trim(), form.password, { remember: form.keepLoggedIn });
        navigate("/admin/default");
      } else {
        await register();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, isLogin ? t("auth.err_login") : t("auth.err_register")));
    } finally {
      setSubmitting(false);
    }
  };

  const signInAsDemo = async () => {
    setForm((p) => ({ ...p, email: DEMO.email, password: DEMO.password }));
    setErrors({});
    setDemoLoading(true);
    try {
      await authApi.login(DEMO.email, DEMO.password, { remember: false });
      navigate("/admin/default");
    } catch (err) {
      toast.error(getErrorMessage(err, t("auth.err_login")));
    } finally {
      setDemoLoading(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setStep(0);
    setErrors({});
    setForm((prev) => ({ ...EMPTY_FORM, email: prev.email }));
  };

  const sendReset = async (event) => {
    event.preventDefault();
    if (!EMAIL_RE.test(resetEmail)) {
      setResetError(t("auth.v_email"));
      return;
    }
    setResetSending(true);
    try {
      await authApi.sendResetPasswordEmail(resetEmail.trim());
      localStorage.setItem("reset-email", resetEmail.trim());
      toast.success(t("auth.check_email"));
      setResetOpen(false);
    } catch (err) {
      setResetError(getErrorMessage(err, t("auth.err_reset_send")));
    } finally {
      setResetSending(false);
    }
  };

  const field = (name) => ({ id: name, name, value: form[name], onChange: handleChange, invalid: Boolean(errors[name]) });
  const selectOptions = useMemo(
    () => ({
      country: countries,
      cityRegion: regions,
      district: districts,
    }),
    [countries, regions, districts]
  );

  // Oddiy funksiya (komponent emas): har renderda yangi komponent turi yaratilib, select qayta o'rnatilmasligi uchun
  const geoSelect = ({ name, label, placeholder, disabled }) => (
    <Field label={label} htmlFor={name} error={errors[name]} required>
      <Select {...field(name)} disabled={disabled}>
        <option value="">{placeholder}</option>
        {selectOptions[name].map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <AuthShell wide={!isLogin}>
      <div className="mb-8">
        <h1 className="text-[28px] font-semibold leading-tight">{isLogin ? t("auth.welcome_title") : t("auth.sign_up")}</h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">{isLogin ? t("auth.sign_in_hint") : t("auth.sign_up_hint")}</p>
      </div>

      {!isLogin && <Stepper steps={steps} current={step} />}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* ---------- Kirish ---------- */}
        {isLogin && DEMO_ENABLED && (
          <div className="rounded-2xl border border-accent-500/30 bg-accent-50 p-4 dark:border-accent-400/20 dark:bg-accent-500/10">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-500 text-white">
                <LuFlaskConical className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("auth.demo_title")}</p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                  {CAME_FOR_DEMO && form.email === DEMO.email ? t("auth.demo_filled") : t("auth.demo_text")}
                </p>
              </div>
            </div>
            <Button type="button" variant="secondary" size="sm" block className="mt-3" loading={demoLoading} onClick={signInAsDemo}>
              {t("auth.demo_btn")}
            </Button>
          </div>
        )}
        {isLogin && (
          <>
            <Field label={t("auth.email_label")} htmlFor="email" error={errors.email}>
              <Input {...field("email")} type="email" icon={LuMail} placeholder="name@example.com" autoComplete="email" autoFocus />
            </Field>
            <Field
              label={
                <span className="flex items-center justify-between">
                  {t("auth.password_label")}
                  <button
                    type="button"
                    className="link text-sm"
                    onClick={() => {
                      setResetEmail(form.email);
                      setResetError("");
                      setResetOpen(true);
                    }}
                  >
                    {t("auth.forgot_password")}
                  </button>
                </span>
              }
              htmlFor="password"
              error={errors.password}
            >
              <PasswordInput {...field("password")} placeholder={t("auth.password_placeholder")} autoComplete="current-password" />
            </Field>
            <Checkbox name="keepLoggedIn" checked={form.keepLoggedIn} onChange={handleChange} label={t("auth.remember_me")} />
          </>
        )}

        {/* ---------- Ro'yxat: 1. Akkaunt ---------- */}
        {!isLogin && step === 0 && (
          <>
            <div>
              <p className="form-label">{t("auth.user_type_label")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <ChoiceCard
                  selected={form.userType === "I"}
                  onClick={() => setForm((p) => ({ ...p, userType: "I" }))}
                  icon={LuUser}
                  title={t("auth.individual")}
                  description={t("auth.individual_hint")}
                />
                <ChoiceCard
                  selected={form.userType === "L"}
                  onClick={() => setForm((p) => ({ ...p, userType: "L" }))}
                  icon={LuBuilding2}
                  title={t("auth.legal_entity")}
                  description={t("auth.legal_hint")}
                />
              </div>
            </div>
            <Field label={t("auth.email_label")} htmlFor="email" error={errors.email} required>
              <Input {...field("email")} type="email" icon={LuMail} placeholder="name@example.com" autoComplete="email" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("auth.password_label")} htmlFor="password" error={errors.password} hint={t("auth.password_hint")} required>
                <PasswordInput {...field("password")} placeholder={t("auth.password_placeholder")} autoComplete="new-password" />
              </Field>
              <Field label={t("auth.repeat_password_label")} htmlFor="repeatPassword" error={errors.repeatPassword} required>
                <PasswordInput {...field("repeatPassword")} placeholder={t("auth.password_placeholder")} autoComplete="new-password" />
              </Field>
            </div>
          </>
        )}

        {/* ---------- Ro'yxat: 2. Shaxsiy ma'lumotlar ---------- */}
        {!isLogin && step === 1 && (
          <>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label={t("auth.last_name_label")} htmlFor="lastName" error={errors.lastName} required>
                <Input {...field("lastName")} placeholder={t("auth.last_name_placeholder")} autoComplete="family-name" />
              </Field>
              <Field label={t("auth.first_name_label")} htmlFor="firstName" error={errors.firstName} required>
                <Input {...field("firstName")} placeholder={t("auth.first_name_placeholder")} autoComplete="given-name" />
              </Field>
              <Field label={t("auth.surname_label")} htmlFor="surname" error={errors.surname} required>
                <Input {...field("surname")} placeholder={t("auth.surname_placeholder")} />
              </Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("auth.phone_label")} htmlFor="phone1" error={errors.phone1} required>
                <div className="flex">
                  <span className="inline-flex items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">+998</span>
                  <Input {...field("phone1")} inputMode="numeric" maxLength={9} placeholder="901234567" className="rounded-l-none" autoComplete="tel-national" />
                </div>
              </Field>
              {form.userType === "I" && (
                <Field label={t("auth.birthdate_label")} htmlFor="birthdate" error={errors.birthdate} required>
                  <Input {...field("birthdate")} type="date" />
                </Field>
              )}
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              {geoSelect({ name: "country", label: t("auth.country_label"), placeholder: t("auth.country_placeholder") })}
              {geoSelect({ name: "cityRegion", label: t("auth.region_label"), placeholder: t("auth.region_placeholder"), disabled: !form.country })}
              {geoSelect({ name: "district", label: t("auth.district_label"), placeholder: t("auth.district_placeholder"), disabled: !form.cityRegion })}
            </div>
            <div className="grid gap-5 sm:grid-cols-[1fr_160px]">
              <Field label={t("auth.address_label")} htmlFor="address1" error={errors.address1} required>
                <Input {...field("address1")} placeholder={t("auth.address_placeholder")} autoComplete="street-address" />
              </Field>
              <Field label={t("auth.zip_label")} htmlFor="zipCode" error={errors.zipCode} required>
                <Input {...field("zipCode")} inputMode="numeric" placeholder={t("auth.zip_placeholder")} autoComplete="postal-code" />
              </Field>
            </div>
          </>
        )}

        {/* ---------- Ro'yxat: 3. Hujjatlar ---------- */}
        {!isLogin && step === 2 && form.userType === "I" && (
          <>
            <Field label={t("auth.jshshir_label")} htmlFor="jshshir" error={errors.jshshir} hint={t("auth.jshshir_hint")} required>
              <Input {...field("jshshir")} inputMode="numeric" maxLength={14} placeholder="12345678901234" className="tabular tracking-wider" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
              <Field label={t("auth.passport_seria_label")} htmlFor="passportSeria" error={errors.passportSeria} required>
                <Input {...field("passportSeria")} maxLength={2} placeholder="AA" className="uppercase tracking-widest" />
              </Field>
              <Field label={t("auth.passport_number_label")} htmlFor="passportNumber" error={errors.passportNumber} required>
                <Input {...field("passportNumber")} inputMode="numeric" maxLength={7} placeholder="1234567" className="tabular tracking-wider" />
              </Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("auth.given_by_label")} htmlFor="givenBy" error={errors.givenBy} required>
                <Input {...field("givenBy")} placeholder={t("auth.given_by_placeholder")} />
              </Field>
              <Field label={t("auth.passport_expire_label")} htmlFor="passportExpireDate" error={errors.passportExpireDate} required>
                <Input {...field("passportExpireDate")} type="date" />
              </Field>
            </div>
          </>
        )}
        {!isLogin && step === 2 && form.userType === "L" && (
          <>
            <Field label={t("auth.company_label")} htmlFor="companyName" error={errors.companyName} required>
              <Input {...field("companyName")} placeholder={t("auth.company_placeholder")} autoComplete="organization" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("auth.bank_label")} htmlFor="bankName" error={errors.bankName} required>
                <Input {...field("bankName")} placeholder={t("auth.bank_placeholder")} />
              </Field>
              <Field label={t("auth.account_label")} htmlFor="accountNumber" error={errors.accountNumber} required>
                <Input {...field("accountNumber")} inputMode="numeric" maxLength={20} placeholder={t("auth.account_placeholder")} className="tabular" />
              </Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label={t("auth.inn_label")} htmlFor="inn" error={errors.inn} required>
                <Input {...field("inn")} inputMode="numeric" maxLength={9} placeholder="123456789" className="tabular" />
              </Field>
              <Field label={t("auth.mfo_label")} htmlFor="mfo" error={errors.mfo} required>
                <Input {...field("mfo")} inputMode="numeric" maxLength={5} placeholder="12345" className="tabular" />
              </Field>
              <Field label={t("auth.oked_label")} htmlFor="oked" error={errors.oked} required>
                <Input {...field("oked")} inputMode="numeric" maxLength={5} placeholder="12345" className="tabular" />
              </Field>
            </div>
          </>
        )}

        {/* ---------- Tugmalar ---------- */}
        <div className={cn("flex gap-3 pt-1", !isLogin && step > 0 && "justify-between")}>
          {!isLogin && step > 0 && (
            <Button variant="secondary" size="lg" icon={LuArrowLeft} onClick={() => setStep((s) => s - 1)}>
              {t("auth.back")}
            </Button>
          )}
          <Button
            type="submit"
            size="lg"
            loading={submitting}
            block={isLogin || step === 0}
            iconRight={!isLogin && step < steps.length - 1 ? LuArrowRight : undefined}
          >
            {isLogin ? t("auth.sign_in") : step < steps.length - 1 ? t("auth.next") : t("auth.sign_up")}
          </Button>
        </div>
      </form>

      <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {isLogin ? t("auth.no_account") : t("auth.have_account")}{" "}
        <button type="button" className="link" onClick={() => switchMode(isLogin ? "register" : "login")}>
          {isLogin ? t("auth.create_account") : t("auth.sign_in")}
        </button>
      </p>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t("auth.reset_title")}
        description={t("auth.reset_hint")}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              {t("auth.cancel")}
            </Button>
            <Button type="submit" form="reset-form" loading={resetSending}>
              {t("auth.reset_submit")}
            </Button>
          </>
        }
      >
        <form id="reset-form" onSubmit={sendReset} noValidate>
          <Field label={t("auth.email_label")} htmlFor="reset-email" error={resetError}>
            <Input
              id="reset-email"
              type="email"
              icon={LuMail}
              value={resetEmail}
              invalid={Boolean(resetError)}
              onChange={(e) => {
                setResetEmail(e.target.value);
                setResetError("");
              }}
              placeholder="name@example.com"
              autoFocus
            />
          </Field>
        </form>
      </Modal>
    </AuthShell>
  );
}
