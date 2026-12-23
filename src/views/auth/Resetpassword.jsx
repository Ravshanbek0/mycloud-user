import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCheck, LuEye, LuEyeOff, LuKeyRound, LuLock } from "react-icons/lu";
import AuthShell from "layouts/auth/AuthShell";
import { Alert, Button, cn, Field } from "components/ui";
import { authApi, getErrorMessage } from "service/api";

/** Parol talablari — foydalanuvchi yozayotganda jonli belgilanadi. */
const useRules = (password, t) => [
  { ok: password.length >= 8, text: t("reset.v_length") },
  { ok: /\d/.test(password), text: t("reset.v_digit") },
];

const Resetpassword = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = new URLSearchParams(useLocation().search);
  const uid = params.get("uid");
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null); // { ok, message }
  const rules = useRules(password, t);
  const valid = rules.every((r) => r.ok);

  useEffect(() => {
    if (!uid || !token) navigate("/auth/sign-in");
  }, [uid, token, navigate]);

  // Parol tiklangach, shu brauzerda email saqlangan bo'lsa avtomatik kiramiz;
  // aks holda (havola boshqa qurilmada ochilgan) kirish sahifasiga yuboramiz.
  const signInWithNewPassword = async () => {
    const email = localStorage.getItem("reset-email");
    localStorage.removeItem("reset-email");
    if (!email) return navigate("/auth/sign-in");
    try {
      await authApi.login(email, password);
      navigate("/admin/default");
    } catch (e) {
      navigate("/auth/sign-in");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!password) return setResult({ ok: false, message: t("reset.v_required") });
    if (!valid) return;
    setSubmitting(true);
    setResult(null);
    try {
      await authApi.resetPassword(uid, token, password);
      setResult({ ok: true, message: t("reset.success") });
      await signInWithNewPassword();
    } catch (err) {
      setResult({ ok: false, message: getErrorMessage(err, t("reset.error")) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <span className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/50 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/5">
        <LuKeyRound className="h-6 w-6" />
      </span>
      <h1 className="text-[28px] font-semibold leading-tight">{t("reset.title")}</h1>
      <p className="mt-2 text-slate-500 dark:text-slate-400">{t("reset.subtitle")}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {result && <Alert tone={result.ok ? "success" : "danger"}>{result.message}</Alert>}
        <Field label={t("reset.new_password")} htmlFor="new-password">
          <div className="relative">
            <LuLock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="new-password"
              type={visible ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setResult(null);
              }}
              placeholder={t("reset.placeholder")}
              autoComplete="new-password"
              autoFocus
              className={cn("form-input pl-10 pr-11", touched && !valid && "form-input-error")}
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              aria-label={visible ? t("auth.hide_password") : t("auth.show_password")}
            >
              {visible ? <LuEyeOff className="h-4 w-4" /> : <LuEye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <ul className="space-y-1.5">
          {rules.map((rule) => (
            <li key={rule.text} className={cn("flex items-center gap-2 text-sm", rule.ok ? "text-emerald-600 dark:text-emerald-400" : touched ? "text-red-600 dark:text-red-400" : "text-slate-500")}>
              <span className={cn("flex h-4 w-4 items-center justify-center rounded-full", rule.ok ? "bg-emerald-100 dark:bg-emerald-500/15" : "bg-slate-100 dark:bg-slate-800")}>
                {rule.ok && <LuCheck className="h-3 w-3" />}
              </span>
              {rule.text}
            </li>
          ))}
        </ul>
        <Button type="submit" size="lg" block loading={submitting}>
          {t("reset.submit")}
        </Button>
        <Button to="/auth/sign-in" variant="ghost" block icon={LuArrowLeft}>
          {t("reset.back_to_sign_in")}
        </Button>
      </form>
    </AuthShell>
  );
};

export default Resetpassword;
