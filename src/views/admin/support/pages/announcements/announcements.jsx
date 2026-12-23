import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuCalendar, LuMegaphone } from "react-icons/lu";
import { Alert, Card, EmptyState, PageHeader, Skeleton } from "components/ui";
import { formatDate, getErrorMessage, listFrom, supportApi } from "service/api";

const Announcements = () => {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    supportApi
      .announcements()
      .then(({ data }) => setItems(listFrom(data)))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [i18n.resolvedLanguage]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("News and Announcements")} description={t("Stay informed with our latest updates")} />
      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon={LuMegaphone} title={t("No announcements at the moment")} text={t("announcements_page.empty_text")} />
        </Card>
      ) : (
        <ol className="relative space-y-6 border-l border-slate-200 pl-6 dark:border-slate-800 sm:pl-8">
          {items.map((item, index) => (
            <li key={item.id} className="relative">
              <span className={`absolute -left-[31px] top-6 h-3 w-3 rounded-full ring-4 ring-slate-50 dark:ring-slate-950 sm:-left-[39px] ${index === 0 ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"}`} />
              <Card as="article" className="p-6">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <time className="tabular inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400" dateTime={item.published_at}>
                    <LuCalendar className="h-3.5 w-3.5" />
                    {formatDate(item.published_at)}
                  </time>
                  {index === 0 && (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">{t("announcements_page.latest")}</span>
                  )}
                </div>
                <h2 className="text-lg font-semibold">{item.title}</h2>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-600 dark:text-slate-300">{item.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export default Announcements;
