import React from "react";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuCompass, LuLayoutDashboard } from "react-icons/lu";
import { Button } from "components/ui";

const NotFoundPage = () => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-12">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/50 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/5">
          <LuCompass className="h-8 w-8" />
        </span>
        <p className="tabular text-sm font-semibold text-brand-600 dark:text-brand-300">404</p>
        <h1 className="mt-2 text-3xl font-semibold">{t("not_found.title")}</h1>
        <p className="mt-3 text-slate-500 dark:text-slate-400">{t("not_found.text")}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button variant="secondary" icon={LuArrowLeft} onClick={() => window.history.back()}>
            {t("go_back")}
          </Button>
          <Button to="/admin/default" icon={LuLayoutDashboard}>
            {t("not_found.home")}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
