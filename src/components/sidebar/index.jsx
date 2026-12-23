import React from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LuPackagePlus, LuX } from "react-icons/lu";
import Logo from "components/brand/Logo";
import { Button, cn } from "components/ui";
import { useShell } from "layouts/admin/ShellContext";
import navigation, { isItemActive } from "./navigation";

const NavItem = ({ item, pathname, count, onNavigate }) => {
  const { t } = useTranslation();
  const active = isItemActive(item, pathname);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-white"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
      )}
    >
      <Icon
        className={cn(
          "h-[18px] w-[18px] shrink-0 transition-colors",
          active ? "text-brand-600 dark:text-brand-400" : "text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300"
        )}
      />
      <span className="truncate">{t(item.label)}</span>
      {count > 0 && (
        <span
          className={cn(
            "tabular ml-auto rounded-full px-2 py-px text-[11px] font-semibold",
            item.badge === "invoices"
              ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
              : "bg-brand-600 text-white"
          )}
        >
          {count}
        </span>
      )}
    </NavLink>
  );
};

const Sidebar = ({ open, onClose }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { cartCount, unpaidInvoices } = useShell();
  const counts = { cart: cartCount, invoices: unpaidInvoices };

  return (
    <>
      {/* Mobil: fon qorayishi */}
      <div
        className={cn("fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 lg:translate-x-0",
          open ? "translate-x-0 shadow-pop" : "-translate-x-full"
        )}
        aria-label={t("nav.menu")}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link to="/admin/default" onClick={onClose} aria-label="MyCloud">
            <Logo />
          </Link>
          <Button variant="ghost" size="icon" onClick={onClose} className="lg:hidden" aria-label={t("Close")}>
            <LuX className="h-5 w-5" />
          </Button>
        </div>

        <nav className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-2">
          {navigation.map((section) => (
            <div key={section.group}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t(section.group)}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavItem key={item.to} item={item} pathname={pathname} count={counts[item.badge]} onNavigate={onClose} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Pastki CTA: asosiy harakat — xizmat buyurtma qilish */}
        <div className="shrink-0 border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="rounded-xl bg-gradient-to-br from-brand-600 to-logo p-4 text-white">
            <p className="text-sm font-semibold">{t("nav.cta_title")}</p>
            <p className="mt-1 text-xs text-white/75">{t("nav.cta_text")}</p>
            <Button to="/admin/order" onClick={onClose} size="sm" variant="secondary" icon={LuPackagePlus} className="mt-3 w-full border-0 !bg-white !text-brand-700 hover:!bg-brand-50">
              {t("nav.cta_button")}
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
