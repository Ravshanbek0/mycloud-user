/**
 * MyCloud UI — barcha sahifalar uchun umumiy komponentlar.
 * Sahifalarda bevosita Tailwind "sehrli" klasslar o'rniga shu komponentlardan foydalaning:
 * shunda tugma, karta, holat belgisi va bo'sh holatlar hamma joyda bir xil ko'rinadi.
 */
import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LuAlertCircle,
  LuAlertTriangle,
  LuCheckCircle2,
  LuInfo,
  LuLoader2,
  LuX,
} from "react-icons/lu";

export const cn = (...classes) => classes.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ Button */

const BUTTON_VARIANTS = {
  primary:
    "bg-brand-600 text-white shadow-sm hover:bg-brand-700 focus-visible:ring-brand-500/40 disabled:bg-brand-600/50",
  secondary:
    "border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:ring-slate-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
  ghost:
    "text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-400/30 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100 focus-visible:ring-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20",
  danger:
    "bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-500/40 disabled:bg-red-600/50",
  "danger-soft":
    "text-red-600 hover:bg-red-50 focus-visible:ring-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10",
  success:
    "bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 focus-visible:ring-emerald-500/40 disabled:bg-emerald-600/50",
};

const BUTTON_SIZES = {
  xs: "h-7 gap-1 rounded-md px-2 text-xs",
  sm: "h-8 gap-1.5 rounded-lg px-3 text-sm",
  md: "h-10 gap-2 rounded-lg px-4 text-sm",
  lg: "h-12 gap-2 rounded-xl px-5 text-[15px]",
  icon: "h-9 w-9 rounded-lg",
};

export const Button = React.forwardRef(function Button(
  { variant = "primary", size = "md", loading = false, icon: Icon, iconRight: IconRight, to, href, className, children, disabled, block, ...props },
  ref
) {
  const classes = cn(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-colors outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60",
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    block && "w-full",
    className
  );
  const iconSize = size === "lg" ? "h-5 w-5" : size === "xs" ? "h-3.5 w-3.5" : "h-4 w-4";
  const content = (
    <>
      {loading ? <LuLoader2 className={cn(iconSize, "animate-spin")} /> : Icon && <Icon className={iconSize} />}
      {children}
      {IconRight && !loading && <IconRight className={iconSize} />}
    </>
  );
  if (to) return <Link ref={ref} to={to} className={classes} {...props}>{content}</Link>;
  if (href) return <a ref={ref} href={href} className={classes} {...props}>{content}</a>;
  return (
    <button ref={ref} type="button" className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
});

export const Spinner = ({ className }) => <LuLoader2 className={cn("h-5 w-5 animate-spin text-brand-600", className)} />;

/* -------------------------------------------------------------------- Card */

export const Card = ({ className, children, as: Tag = "div", ...props }) => (
  <Tag className={cn("card", className)} {...props}>
    {children}
  </Tag>
);

export const CardHeader = ({ title, description, actions, icon: Icon, className, children }) => (
  <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-6", className)}>
    <div className="flex min-w-0 items-start gap-3">
      {Icon && (
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      )}
      <div className="min-w-0">
        {title && <h3 className="text-base font-semibold">{title}</h3>}
        {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
        {children}
      </div>
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const CardBody = ({ className, children }) => <div className={cn("px-5 py-5 sm:px-6", className)}>{children}</div>;

/* -------------------------------------------------------------- PageHeader */

export const PageHeader = ({ title, description, actions, eyebrow }) => (
  <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">{eyebrow}</p>}
      <h1 className="text-2xl font-semibold sm:text-[28px] sm:leading-9">{title}</h1>
      {description && <p className="mt-1.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400 sm:text-[15px]">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* ------------------------------------------------------------------- Badge */

const BADGE_TONES = {
  gray: "bg-slate-100 text-slate-700 ring-slate-500/10 dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/15 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-400/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  red: "bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/15 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-400/20",
};
const DOT_TONES = {
  gray: "bg-slate-400",
  brand: "bg-brand-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
};

export const Badge = ({ tone = "gray", dot = false, className, children }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
      BADGE_TONES[tone],
      className
    )}
  >
    {dot && <span className={cn("h-1.5 w-1.5 rounded-full", DOT_TONES[tone])} />}
    {children}
  </span>
);

/**
 * Har qanday obyekt holati uchun yagona belgi: xizmat, hisob-faktura, tiket, tranzaksiya.
 * `kind` faqat tarjima kalitini tanlaydi; rang holat nomidan olinadi.
 */
const STATUS_TONES = {
  active: "green",
  paid: "green",
  completed: "green",
  answered: "brand",
  open: "brand",
  pending: "amber",
  unpaid: "amber",
  suspended: "red",
  failed: "red",
  expired: "gray",
  canceled: "gray",
  cancelled: "gray",
  closed: "gray",
};

export const StatusBadge = ({ status, kind }) => {
  const { t } = useTranslation();
  const tone = STATUS_TONES[status] || "gray";
  let label;
  if (kind === "invoice") label = t(`invoices_page.status_${status}`);
  else if (kind === "ticket") label = t(`support_page.status.${status}`);
  else if (kind === "order") label = t(`orders.status_${status}`);
  else label = t(status);
  return (
    <Badge tone={tone} dot>
      {label}
    </Badge>
  );
};

/* ------------------------------------------------------------------- Alert */

const ALERT_STYLES = {
  info: ["border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100", LuInfo, "text-brand-600 dark:text-brand-300"],
  success: ["border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100", LuCheckCircle2, "text-emerald-600 dark:text-emerald-300"],
  warning: ["border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100", LuAlertTriangle, "text-amber-600 dark:text-amber-300"],
  danger: ["border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100", LuAlertCircle, "text-red-600 dark:text-red-300"],
};

export const Alert = ({ tone = "info", title, children, onClose, className, action }) => {
  const { t } = useTranslation();
  const [box, Icon, iconColor] = ALERT_STYLES[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", box, className)}>
      <Icon className={cn("mt-0.5 h-[18px] w-[18px] shrink-0", iconColor)} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
      {action}
      {onClose && (
        <button type="button" onClick={onClose} aria-label={t("Close")} className="-m-1 rounded-md p-1 opacity-60 transition hover:opacity-100">
          <LuX className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};

/* -------------------------------------------------------------- EmptyState */

export const EmptyState = ({ icon: Icon, title, text, action, className }) => (
  <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
    {Icon && (
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-8 ring-slate-50 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-800/40">
        <Icon className="h-6 w-6" />
      </div>
    )}
    <h3 className="text-base font-semibold">{title}</h3>
    {text && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{text}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

/* ---------------------------------------------------------------- Skeleton */

export const Skeleton = ({ className }) => <div className={cn("animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800", className)} />;

export const PageLoader = () => (
  <div className="space-y-6" aria-busy="true">
    <div className="space-y-2">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
    </div>
    <Skeleton className="h-72" />
  </div>
);

/* ---------------------------------------------------------------- StatCard */

const STAT_TONES = {
  brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300",
  green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300",
  violet: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300",
  red: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300",
};

export const StatCard = ({ label, value, icon: Icon, tone = "brand", footer, to }) => {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        {Icon && (
          <span className={cn("flex h-9 w-9 items-center justify-center rounded-lg", STAT_TONES[tone])}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="tabular mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">{value}</p>
      {footer && <div className="mt-3 text-sm text-slate-500 dark:text-slate-400">{footer}</div>}
    </>
  );
  const classes = "card block p-5 transition";
  return to ? (
    <Link to={to} className={cn(classes, "hover:border-slate-300 hover:shadow-pop dark:hover:border-slate-700")}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
};

/* -------------------------------------------------------------------- Tabs */

export const Tabs = ({ tabs, value, onChange, className }) => (
  <div className={cn("inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80", className)} role="tablist">
    {tabs.map((tab) => {
      const active = tab.value === value;
      return (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.value)}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
            active
              ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span
              className={cn(
                "tabular rounded-full px-1.5 text-xs",
                active ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
              )}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

/* ------------------------------------------------------------- Form fields */

export const Field = ({ label, htmlFor, error, hint, required, className, children }) => (
  <div className={className}>
    {label && (
      <label htmlFor={htmlFor} className="form-label">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
    )}
    {children}
    {error ? <p className="form-error">{error}</p> : hint ? <p className="form-hint">{hint}</p> : null}
  </div>
);

export const Input = React.forwardRef(function Input({ className, invalid, icon: Icon, suffix, ...props }, ref) {
  if (!Icon && !suffix) return <input ref={ref} className={cn("form-input", invalid && "form-input-error", className)} {...props} />;
  return (
    <div className="relative">
      {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />}
      <input ref={ref} className={cn("form-input", Icon && "pl-10", suffix && "pr-14", invalid && "form-input-error", className)} {...props} />
      {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">{suffix}</span>}
    </div>
  );
});

export const Select = React.forwardRef(function Select({ className, invalid, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        "form-input appearance-none bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-10",
        "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2394a3b8%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')]",
        invalid && "form-input-error",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export const Textarea = React.forwardRef(function Textarea({ className, invalid, ...props }, ref) {
  return <textarea ref={ref} className={cn("form-input min-h-[120px] resize-y", invalid && "form-input-error", className)} {...props} />;
});

export const Checkbox = ({ label, className, ...props }) => (
  <label className={cn("inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300", className)}>
    <input
      type="checkbox"
      className="h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-500 dark:border-slate-600"
      {...props}
    />
    {label}
  </label>
);

/**
 * Tanlov kartasi (to'lov usuli, tarif davri va h.k.) — radio tugmaning chiroyli varianti.
 */
export const ChoiceCard = ({ selected, onClick, title, description, icon: Icon, aside, disabled, className }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={selected}
    className={cn(
      "relative flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
      selected
        ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500 dark:border-brand-400 dark:bg-brand-500/10 dark:ring-brand-400"
        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600",
      className
    )}
  >
    {Icon && (
      <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400")}>
        <Icon className="h-4 w-4" />
      </span>
    )}
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{title}</span>
      {description && <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{description}</span>}
    </span>
    {aside && <span className="shrink-0 text-sm font-semibold text-slate-900 dark:text-white">{aside}</span>}
    <span
      className={cn(
        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
        selected ? "border-brand-600 bg-brand-600" : "border-slate-300 dark:border-slate-600"
      )}
    >
      {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
    </span>
  </button>
);

/* ------------------------------------------------------------------- Modal */

export const Modal = ({ open, onClose, title, description, children, footer, size = "md" }) => {
  const { t } = useTranslation();
  const panelRef = useRef(null);
  // onClose har renderda yangi funksiya bo'lishi mumkin: effekt qayta ishlab, fokusni inputdan tortib olmasin
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onCloseRef.current?.();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // autoFocus'li input bo'lmasa, oynaning o'zini fokuslaymiz (klaviatura uchun)
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;
  const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl" };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92vh] w-full animate-scale-in flex-col overflow-hidden rounded-t-2xl bg-white shadow-pop outline-none dark:bg-slate-900 sm:rounded-2xl",
          widths[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t("Close")} className="-mr-2">
            <LuX className="h-5 w-5" />
          </Button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------ DescriptionList */

export const DetailRow = ({ label, children, className }) => (
  <div className={cn("flex items-start justify-between gap-4 py-2.5 text-sm", className)}>
    <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="text-right font-medium text-slate-900 dark:text-white">{children}</dd>
  </div>
);
