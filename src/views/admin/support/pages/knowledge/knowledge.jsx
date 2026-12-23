import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuBookOpen, LuChevronRight, LuFileText, LuLifeBuoy, LuSearch } from "react-icons/lu";
import { Alert, Button, Card, cn, EmptyState, Input, Skeleton } from "components/ui";
import { formatDate, getErrorMessage, listFrom, supportApi } from "service/api";

const Knowledge = () => {
  const { t, i18n } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [articles, setArticles] = useState([]);
  const [category, setCategory] = useState(null);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [openArticle, setOpenArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    supportApi
      .knowledgeCategories()
      .then(({ data }) => setCategories(listFrom(data)))
      .catch(() => setCategories([]));
  }, [i18n.resolvedLanguage]);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (category) params.category = category;
      if (appliedQuery) params.search = appliedQuery;
      const { data } = await supportApi.knowledgeArticles(params);
      setArticles(listFrom(data));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
    // Til o'zgarsa maqolalar shu tilda qayta yuklanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, appliedQuery, i18n.resolvedLanguage]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const submitSearch = (e) => {
    e.preventDefault();
    setOpenArticle(null);
    setAppliedQuery(query.trim());
  };

  return (
    <>
      {/* Qidiruv bilan sarlavha */}
      <div className="relative mb-8 overflow-hidden rounded-2xl bg-gradient-to-br from-logo via-brand-900 to-brand-700 px-6 py-10 text-center text-white sm:px-10">
        <div className="absolute inset-0 opacity-[0.12] [background-image:radial-gradient(rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:18px_18px]" />
        <div className="relative mx-auto max-w-xl">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/20">
            <LuBookOpen className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-semibold !text-white sm:text-3xl">{t("Knowledge Base")}</h1>
          <p className="mt-2 text-white/70">{t("contacting support")}</p>
          <form onSubmit={submitSearch} className="mt-6 flex gap-2 rounded-xl bg-white p-1.5 shadow-pop dark:bg-slate-900">
            <Input
              icon={LuSearch}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("What are you looking for")}
              className="border-0 shadow-none focus:ring-0 dark:bg-slate-900"
            />
            <Button type="submit">{t("Search")}</Button>
          </form>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {categories.length > 0 && (
          <nav className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-0.5" aria-label={t("knowledge_page.categories")}>
            <p className="mb-2 hidden px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 lg:block">{t("knowledge_page.categories")}</p>
            {[{ id: null, name: t("knowledge_page.all") }, ...categories].map((c) => (
              <button
                key={c.id ?? "all"}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  setOpenArticle(null);
                }}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                  category === c.id ? "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
              >
                {c.name}
                {c.articles_count != null && <span className="tabular text-xs text-slate-400">{c.articles_count}</span>}
              </button>
            ))}
          </nav>
        )}

        <div className={cn(!categories.length && "lg:col-span-2")}>
          {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

          {openArticle ? (
            <Card as="article" className="p-6 sm:p-8">
              <Button variant="ghost" size="sm" icon={LuArrowLeft} onClick={() => setOpenArticle(null)} className="-ml-2 mb-4">
                {t("Back")}
              </Button>
              <p className="text-xs font-medium text-brand-600 dark:text-brand-300">{openArticle.category_name}</p>
              <h2 className="mt-1 text-2xl font-semibold">{openArticle.title}</h2>
              <p className="tabular mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDate(openArticle.updated_at)}</p>
              <div className="mt-6 whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">{openArticle.body}</div>
              <div className="mt-8 flex flex-col gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600 dark:text-slate-300">{t("knowledge_page.still_need_help")}</p>
                <Button to="/admin/support/help" variant="secondary" size="sm" icon={LuLifeBuoy}>{t("New Ticket")}</Button>
              </div>
            </Card>
          ) : loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : articles.length === 0 ? (
            <Card>
              <EmptyState
                icon={LuSearch}
                title={appliedQuery ? t("knowledge_page.not_found", { query: appliedQuery }) : t("knowledge_page.empty")}
                action={<Button to="/admin/support/help" variant="secondary" icon={LuLifeBuoy}>{t("New Ticket")}</Button>}
              />
            </Card>
          ) : (
            <Card>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {articles.map((article) => (
                  <li key={article.id}>
                    <button type="button" onClick={() => setOpenArticle(article)} className="group flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <LuFileText className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300">{article.title}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{article.category_name}</span>
                      </span>
                      <LuChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-slate-600" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
};

export default Knowledge;
