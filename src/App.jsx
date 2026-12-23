import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { LuArrowLeft, LuLink2Off, LuLoader2, LuMailCheck, LuMailWarning } from "react-icons/lu";
import AuthShell from "layouts/auth/AuthShell";
import { Alert, Button } from "components/ui";
import useTheme from "hooks/useTheme";
import AdminLayout from "layouts/admin";
import AuthLayout from "layouts/auth";
import { useTranslation } from "react-i18next";
import routes from "./routes";
import DemoPay from "views/demo-pay";
import { authApi, getErrorMessage, isAuthenticated as hasSession } from "service/api";

const ProtectedRoute = ({ children }) => {
  const isAuthenticated = hasSession();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/auth/sign-in" state={{ from: location }} replace />;
  }
  return children;
};

/** Holat ekrani (email tasdiqlash, xato): ikonka, sarlavha, matn va harakatlar. */
const StatusScreen = ({ icon: Icon, tone = "brand", title, text, children }) => {
  const tones = {
    brand: "bg-brand-50 text-brand-600 ring-brand-50/50 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/5",
    green: "bg-emerald-50 text-emerald-600 ring-emerald-50/50 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/5",
    red: "bg-red-50 text-red-600 ring-red-50/50 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/5",
  };
  return (
    <AuthShell>
      <div className="text-center">
        <span className={`mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl ring-8 ${tones[tone]}`}>
          <Icon className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {text && <p className="mt-2 text-slate-500 dark:text-slate-400">{text}</p>}
        <div className="mt-8 space-y-3">{children}</div>
      </div>
    </AuthShell>
  );
};

const ConfirmationPage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const email = searchParams.get("email");
  const uid = searchParams.get("uid");
  const token = searchParams.get("token");
  const [state, setState] = useState("loading"); // loading | done | error
  const [error, setError] = useState(null);
  const [resend, setResend] = useState({ sending: false, done: false, error: null });

  useEffect(() => {
    if (!uid || !token) {
      setError(t("confirm_email.invalid_link"));
      setState("error");
      return;
    }
    authApi
      .verifyEmail(uid, token)
      .then(() => setState("done"))
      .catch((err) => {
        setError(getErrorMessage(err, t("confirm_email.failed")));
        setState("error");
      });
  }, [uid, token, t]);

  const resendVerificationEmail = async () => {
    if (!email) {
      setResend({ sending: false, done: false, error: t("confirm_email.missing_email") });
      return;
    }
    setResend({ sending: true, done: false, error: null });
    try {
      await authApi.resendVerification(email);
      setResend({ sending: false, done: true, error: null });
    } catch (err) {
      setResend({ sending: false, done: false, error: getErrorMessage(err, t("confirm_email.resend_failed")) });
    }
  };

  if (state === "loading") {
    return (
      <StatusScreen icon={LuLoader2} title={t("confirm_email.verifying")}>
        <span className="sr-only">{t("confirm_email.verifying")}</span>
      </StatusScreen>
    );
  }

  if (state === "error") {
    return (
      <StatusScreen icon={LuMailWarning} tone="red" title={t("confirm_email.error_title")} text={error}>
        {resend.done && <Alert tone="success">{t("confirm_email.resent")}</Alert>}
        {resend.error && <Alert tone="danger">{resend.error}</Alert>}
        {email && !resend.done && (
          <Button size="lg" block loading={resend.sending} onClick={resendVerificationEmail}>
            {t("confirm_email.resend")}
          </Button>
        )}
        <Button to="/auth/sign-in" variant="ghost" block icon={LuArrowLeft}>
          {t("confirm_email.to_sign_in")}
        </Button>
      </StatusScreen>
    );
  }

  const signedIn = hasSession();
  return (
    <StatusScreen icon={LuMailCheck} tone="green" title={t("confirm_email.done_title")} text={t("confirm_email.done_text")}>
      <Button to={signedIn ? "/admin/default" : "/auth/sign-in"} size="lg" block>
        {signedIn ? t("confirm_email.to_cabinet") : t("confirm_email.to_sign_in")}
      </Button>
    </StatusScreen>
  );
};

const ErrorPage = () => {
  const { t } = useTranslation();
  return (
    <StatusScreen icon={LuLink2Off} tone="red" title={t("error_page.title")} text={t("error_page.invalid_link")}>
      <Button to="/auth/sign-in" size="lg" block>
        {t("error_page.to_sign_in")}
      </Button>
    </StatusScreen>
  );
};

const App = () => {
  const { theme } = useTheme();
  return (
    <>
    <ToastContainer position="top-right" autoClose={4000} newestOnTop theme={theme === "dark" ? "dark" : "light"} />
    <Routes>
      <Route path="/" element={<Navigate to="/auth/sign-in" replace />} />
      <Route path="auth/*" element={<AuthLayout />}>
        {routes
          .filter((route) => route.layout === "/auth")
          .map((route, index) => (
            <Route key={index} path={route.path} element={route.component} />
          ))}
      </Route>
      <Route
        path="admin/*"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        {routes
          .filter((route) => route.layout === "/admin")
          .map((route, index) => (
            <Route key={index} path={route.path} element={route.component} />
          ))}
      </Route>
      <Route
        path="/demo-pay"
        element={
          <ProtectedRoute>
            <DemoPay />
          </ProtectedRoute>
        }
      />
      <Route path="/auth/confirm-email" element={<ConfirmationPage />} />
      <Route path="/auth/error" element={<ErrorPage />} />
      <Route path="*" element={<Navigate to="/auth/sign-in" replace />} />
    </Routes>
    </>
  );
};

export default App;