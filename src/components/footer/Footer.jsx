import React from "react";
import { useTranslation } from "react-i18next";
import FooterLinks from "./FooterLinks";

const Footer = () => {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-sm text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6 lg:px-8">
        <p>
          © {new Date().getFullYear()} MyCloud. {t("footer_links.rights")}
        </p>
        <FooterLinks supportHref="/admin/support/help" />
      </div>
    </footer>
  );
};

export default Footer;
