import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LuCheck,
  LuChevronDown,
  LuGlobe,
  LuLogOut,
  LuMenu,
  LuMoon,
  LuShoppingCart,
  LuSun,
  LuUser,
  LuWallet,
} from "react-icons/lu";
import { authApi, formatMoney } from "service/api";
import useTheme from "hooks/useTheme";
import { Button, cn } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import { findActiveItem } from "components/sidebar/navigation";
import NotificationBell from "./NotificationBell";

// Til nomlari har doim o'z tilida yoziladi (foydalanuvchi o'z tilini tanib olishi uchun)
export const LANGUAGES = [
  { code: "uz", short: "UZ", name: "O‘zbekcha" },
  { code: "ru", short: "RU", name: "Русский" },
  { code: "en", short: "EN", name: "English" },
];

/** Tashqariga bosilganda yoki Esc bosilganda yopiladigan menyu. */
const useDisclosure = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
};

const MenuPanel = ({ open, className, children }) =>
  open ? (
    <div className={cn("absolute right-0 top-full z-50 mt-2 origin-top-right animate-scale-in rounded-xl border border-slate-200 bg-white p-1.5 shadow-pop dark:border-slate-700 dark:bg-slate-900", className)}>
      {children}
    </div>
  ) : null;

export const LanguageSwitcher = ({ className }) => {
  const { t, i18n } = useTranslation();
  const { open, setOpen, ref } = useDisclosure();
  const current = LANGUAGES.find((l) => l.code === i18n.resolvedLanguage) || LANGUAGES[0];
  return (
    <div ref={ref} className={cn("relative", className)}>
      <Button variant="ghost" size="sm" icon={LuGlobe} iconRight={LuChevronDown} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={t("nav.language")}>
        {current.short}
      </Button>
      <MenuPanel open={open} className="w-44">
        {LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            role="menuitemradio"
            aria-checked={lang.code === current.code}
            onClick={() => {
              i18n.changeLanguage(lang.code);
              document.documentElement.lang = lang.code;
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span>
              <span className="mr-2 inline-block w-6 text-xs font-semibold text-slate-400">{lang.short}</span>
              {lang.name}
            </span>
            {lang.code === current.code && <LuCheck className="h-4 w-4 text-brand-600" />}
          </button>
        ))}
      </MenuPanel>
    </div>
  );
};

export const ThemeToggle = () => {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  const label = dark ? t("nav.theme_light") : t("nav.theme_dark");
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={label}>
      {dark ? <LuSun className="h-[18px] w-[18px]" /> : <LuMoon className="h-[18px] w-[18px]" />}
    </Button>
  );
};

const Avatar = ({ user, size = "h-9 w-9" }) => {
  const initial = (user?.first_name || user?.email || "?").charAt(0).toUpperCase();
  return user?.avatar ? (
    <img className={cn(size, "rounded-full object-cover")} src={user.avatar} alt="" />
  ) : (
    <span className={cn(size, "flex items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-logo text-sm font-semibold text-white")}>{initial}</span>
  );
};

const UserMenu = () => {
  const { t } = useTranslation();
  const { user } = useShell();
  const { open, setOpen, ref } = useDisclosure();
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const itemCls = "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("nav.account_menu")}
        className="flex items-center gap-2 rounded-full p-0.5 pr-2 transition hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Avatar user={user} />
        <LuChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
      </button>
      <MenuPanel open={open} className="w-64">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Avatar user={user} size="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{fullName || t("nav.guest")}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
          </div>
        </div>
        <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
        <Link to="/admin/profile" onClick={() => setOpen(false)} className={itemCls}>
          <LuUser className="h-4 w-4 text-slate-400" />
          {t("profile_settings")}
        </Link>
        <Link to="/admin/payments" onClick={() => setOpen(false)} className={itemCls}>
          <LuWallet className="h-4 w-4 text-slate-400" />
          {t("payments")}
        </Link>
        <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
        <button
          type="button"
          onClick={async () => {
            await authApi.logout().catch(() => {});
            window.location.href = "/auth/sign-in";
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <LuLogOut className="h-4 w-4" />
          {t("logout")}
        </button>
      </MenuPanel>
    </div>
  );
};

const Navbar = ({ onOpenSidenav }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { balance, cartCount } = useShell();
  const active = findActiveItem(pathname);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Button variant="ghost" size="icon" onClick={onOpenSidenav} className="-ml-2 lg:hidden" aria-label={t("nav.open_menu")}>
          <LuMenu className="h-5 w-5" />
        </Button>
        <p className="truncate text-sm font-medium text-slate-500 dark:text-slate-400">
          <span className="hidden sm:inline">{t("nav.cabinet")}</span>
          {active && (
            <>
              <span className="mx-2 hidden text-slate-300 dark:text-slate-600 sm:inline">/</span>
              <span className="text-slate-900 dark:text-white">{t(active.label)}</span>
            </>
          )}
        </p>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          {balance !== null && (
            <Link
              to="/admin/payments"
              className="mr-1 hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 md:flex"
            >
              <LuWallet className="h-4 w-4 text-slate-400" />
              <span className="text-slate-500 dark:text-slate-400">{t("nav.balance")}</span>
              <span className="tabular whitespace-nowrap font-semibold text-slate-900 dark:text-white">{formatMoney(balance)}</span>
            </Link>
          )}
          <LanguageSwitcher />
          <ThemeToggle />
          <NotificationBell />
          <Link
            to="/admin/cart"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label={t("cart")}
          >
            <LuShoppingCart className="h-[18px] w-[18px]" />
            {cartCount > 0 && (
              <span className="tabular absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950">
                {cartCount}
              </span>
            )}
          </Link>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 dark:bg-slate-800 sm:block" />
          <UserMenu />
        </div>
      </div>
    </header>
  );
};

export default Navbar;
