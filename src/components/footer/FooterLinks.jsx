import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" };

/** Kabinet va kirish sahifalari uchun umumiy footer havolalari. */
const FooterLinks = ({ supportHref = "mailto:rnabijonov66@gmail.com" }) => {
  const { t } = useTranslation();
  const links = [
    { label: t("footer_links.support"), href: supportHref },
    { label: t("footer_links.license"), href: "https://planoraup.uz" },
    { label: t("footer_links.terms"), href: "https://planoraup.uz" },
    { label: t("footer_links.blog"), href: "https://planoraup.uz" },
  ];
  const cls = "transition hover:text-slate-900 dark:hover:text-white";
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
      {links.map((link) => (
        <li key={link.label}>
          {link.href.startsWith("/") ? (
            <Link to={link.href} className={cls}>{link.label}</Link>
          ) : (
            <a href={link.href} className={cls} {...(link.href.startsWith("http") ? EXTERNAL : {})}>{link.label}</a>
          )}
        </li>
      ))}
    </ul>
  );
};

export default FooterLinks;
