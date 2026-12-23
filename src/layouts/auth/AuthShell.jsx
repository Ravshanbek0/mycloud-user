import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuCpu, LuHardDrive, LuHeadphones, LuServer, LuShieldCheck, LuWallet, LuZap } from "react-icons/lu";
import Logo from "components/brand/Logo";
import FooterLinks from "components/footer/FooterLinks";
import { LanguageSwitcher, ThemeToggle } from "components/navbar";
import { cn } from "components/ui";

const Meter = ({ icon: Icon, label, value }) => (
  <div>
    <div className="mb-1.5 flex items-center justify-between text-xs text-white/70">
      <span className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="tabular font-medium text-white">{value}%</span>
    </div>
    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full bg-gradient-to-r from-brand-300 to-accent-400" style={{ width: `${value}%` }} />
    </div>
  </div>
);

/** O'ng tomondagi brend paneli (faqat katta ekranlarda). Kartochka — mahsulot interfeysi illyustratsiyasi. */
const BrandPanel = () => {
  const { t } = useTranslation();
  const features = [
    { icon: LuZap, text: t("auth_panel.f_fast") },
    { icon: LuShieldCheck, text: t("auth_panel.f_secure") },
    { icon: LuWallet, text: t("auth_panel.f_payments") },
    { icon: LuHeadphones, text: t("auth_panel.f_support") },
  ];
  return (
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-logo via-brand-950 to-slate-950 lg:flex lg:flex-col lg:justify-center">
      {/* Fon: nozik nuqtali to'r va yorug' dog'lar */}
      <div className="absolute inset-0 opacity-[0.15] [background-image:radial-gradient(rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-500/30 blur-3xl" />
      <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-accent-500/20 blur-3xl" />

      <div className="relative mx-auto w-full max-w-lg px-12 py-16 text-white">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {t("auth_panel.badge")}
        </p>
        <h2 className="text-[34px] font-semibold leading-tight !text-white">{t("auth_panel.title")}</h2>
        <p className="mt-4 text-base leading-relaxed text-white/70">{t("auth_panel.text")}</p>

        <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4">
          {features.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-sm text-white/85">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-inset ring-white/10">
                <Icon className="h-4 w-4" />
              </span>
              <span className="pt-1.5">{text}</span>
            </li>
          ))}
        </ul>

        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-md" aria-hidden="true">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/30 ring-1 ring-inset ring-white/10">
                <LuServer className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">VPS-500</p>
                <p className="text-xs text-white/60">2 vCPU · 4 GB RAM · 50 GB NVMe</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {t("active")}
            </span>
          </div>
          <div className="mt-5 space-y-3">
            <Meter icon={LuCpu} label="CPU" value={34} />
            <Meter icon={LuHardDrive} label="RAM" value={58} />
          </div>
        </div>
      </div>
    </aside>
  );
};

/**
 * Kirish/ro'yxatdan o'tish/tasdiqlash sahifalari uchun umumiy karkas:
 * chapda forma, o'ngda brend paneli. `wide` — ro'yxatdan o'tish formasi uchun kengroq ustun.
 */
const AuthShell = ({ children, wide = false }) => {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
      <div className="flex min-h-screen flex-col px-5 py-5 sm:px-10">
        <header className="flex items-center justify-between">
          <Link to="/auth/sign-in" aria-label="MyCloud">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className={cn("w-full animate-slide-up", wide ? "max-w-xl" : "max-w-[400px]")}>{children}</div>
        </main>
        <footer className="flex flex-col items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 sm:flex-row">
          <p>
            © {new Date().getFullYear()} MyCloud. {t("footer_links.rights")}
          </p>
          <FooterLinks />
        </footer>
      </div>
      <BrandPanel />
    </div>
  );
};

export default AuthShell;
