import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuArrowLeft, LuInbox, LuLifeBuoy, LuLock, LuMessageSquare, LuPlus, LuSend } from "react-icons/lu";
import { Alert, Button, Card, cn, EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea } from "components/ui";
import { formatDateTime, getErrorMessage, listFrom, supportApi } from "service/api";

const NewTicketModal = ({ open, departments, onClose, onCreated }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ department: "", subject: "", message: "" });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setForm({ department: departments[0]?.id || "", subject: "", message: "" });
      setErrors({});
      setError(null);
    }
  }, [open, departments]);

  const update = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.subject.trim()) next.subject = t("support_page.required_fields");
    if (!form.message.trim()) next.message = t("support_page.required_fields");
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await supportApi.createTicket({ department: form.department, subject: form.subject.trim(), message: form.message.trim() });
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t("Submit a Support Ticket")}
      description={t("support_page.new_hint")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" form="new-ticket" icon={LuSend} loading={saving}>{t("Submit")}</Button>
        </>
      }
    >
      <form id="new-ticket" onSubmit={submit} noValidate className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
          <Field label={t("Support Department")} htmlFor="ticket-department">
            <Select id="ticket-department" value={form.department} onChange={update("department")}>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("Subject")} htmlFor="ticket-subject" error={errors.subject} required>
            <Input id="ticket-subject" maxLength={255} value={form.subject} onChange={update("subject")} invalid={Boolean(errors.subject)} placeholder={t("Your subject")} autoFocus />
          </Field>
        </div>
        <Field label={t("Message")} htmlFor="ticket-message" error={errors.message} required>
          <Textarea id="ticket-message" rows={7} maxLength={10000} value={form.message} onChange={update("message")} invalid={Boolean(errors.message)} placeholder={t("support_page.message_placeholder")} />
        </Field>
      </form>
    </Modal>
  );
};

/** Tiket yozishmasi: xabarlar (chat ko'rinishida) va javob formasi. */
const Conversation = ({ ticketId, onBack, onChanged }) => {
  const { t } = useTranslation();
  const [ticket, setTicket] = useState(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await supportApi.ticket(ticketId);
      setTicket(data);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [ticketId]);

  useEffect(() => {
    setTicket(null);
    setError(null);
    setReply("");
    load();
  }, [load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [ticket?.messages?.length]);

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const send = (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    run(async () => {
      await supportApi.reply(ticketId, reply.trim());
      setReply("");
    });
  };

  if (!ticket) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center p-6">
        {error ? <Alert tone="danger">{error}</Alert> : <Spinner className="h-6 w-6" />}
      </div>
    );
  }

  const closed = ticket.status === "closed";
  return (
    <div className="flex h-full min-h-[520px] flex-col">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <Button variant="ghost" size="icon" onClick={onBack} className="-ml-2 lg:hidden" aria-label={t("go_back")}>
          <LuArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{ticket.subject}</h2>
          <p className="tabular text-xs text-slate-500 dark:text-slate-400">
            #{ticket.id} · {ticket.department_name} · {formatDateTime(ticket.created_at)}
          </p>
        </div>
        <StatusBadge status={ticket.status} kind="ticket" />
        {!closed && (
          <Button variant="secondary" size="sm" icon={LuLock} loading={busy} onClick={() => run(() => supportApi.closeTicket(ticketId))} className="hidden sm:inline-flex">
            {t("support_page.close_ticket")}
          </Button>
        )}
      </div>

      <div className="scrollbar-thin max-h-[55vh] flex-1 space-y-4 overflow-y-auto bg-slate-50/60 px-5 py-5 dark:bg-slate-950/30">
        {ticket.messages.map((m) => {
          const staff = m.is_staff_reply;
          return (
            <div key={m.id} className={cn("flex", staff ? "justify-start" : "justify-end")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm",
                  staff ? "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700" : "rounded-br-md bg-brand-600 text-white"
                )}
              >
                <div className={cn("mb-1 flex items-center gap-2 text-xs", staff ? "text-slate-500 dark:text-slate-400" : "text-white/75")}>
                  <span className="font-semibold">{staff ? `${m.author_name} · ${t("support_page.staff")}` : m.author_name}</span>
                  <span className="tabular">{formatDateTime(m.created_at)}</span>
                </div>
                <p className="whitespace-pre-line leading-relaxed">{m.body}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && <Alert tone="danger" className="mx-5 mt-3">{error}</Alert>}
      {closed ? (
        <p className="flex items-center gap-2 border-t border-slate-100 px-5 py-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <LuLock className="h-4 w-4" />
          {t("support_page.closed_note")}
        </p>
      ) : (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-slate-100 p-4 dark:border-slate-800">
          <Textarea
            rows={2}
            maxLength={10000}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(e);
            }}
            placeholder={t("support_page.reply_placeholder")}
            className="min-h-[44px] resize-none"
          />
          <Button type="submit" icon={LuSend} loading={busy} disabled={!reply.trim()}>
            <span className="hidden sm:inline">{t("support_page.send_reply")}</span>
          </Button>
        </form>
      )}
    </div>
  );
};

const Support = () => {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [activeId, setActiveId] = useState(null);

  const loadTickets = useCallback(async () => {
    try {
      const { data } = await supportApi.tickets();
      const list = listFrom(data);
      setTickets(list);
      return list;
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const { data } = await supportApi.departments();
        setDepartments(listFrom(data));
      } catch (err) {
        setError(getErrorMessage(err));
      }
      const list = await loadTickets();
      // Kompyuterda birinchi tiket darhol ochiladi (ikki panelli ko'rinish bo'sh turmasin)
      if (list?.length && window.matchMedia("(min-width: 1024px)").matches) setActiveId((id) => id ?? list[0].id);
      setLoading(false);
    })();
  }, [loadTickets, t]);

  return (
    <>
      <PageHeader
        title={t("Support Tickets")}
        description={t("Need answers")}
        actions={
          <Button icon={LuPlus} onClick={() => setCreating(true)} disabled={!departments.length}>
            {t("New Ticket")}
          </Button>
        }
      />
      {error && <Alert tone="danger" className="mb-6">{error}</Alert>}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-6">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={LuLifeBuoy}
            title={t("No tickets found")}
            text={t("support_page.empty_text")}
            action={<Button icon={LuPlus} onClick={() => setCreating(true)} disabled={!departments.length}>{t("New Ticket")}</Button>}
          />
        ) : (
          <div className="grid lg:grid-cols-[340px_minmax(0,1fr)]">
            <ul className={cn("scrollbar-thin divide-y divide-slate-100 overflow-y-auto border-slate-100 dark:divide-slate-800 dark:border-slate-800 lg:max-h-[680px] lg:border-r", activeId && "hidden lg:block")}>
              {tickets.map((ticket) => (
                <li key={ticket.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(ticket.id)}
                    className={cn("flex w-full flex-col gap-1.5 px-5 py-4 text-left transition", activeId === ticket.id ? "bg-brand-50/70 dark:bg-brand-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800/40")}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="tabular text-xs text-slate-500 dark:text-slate-400">#{ticket.id} · {ticket.department_name}</span>
                      <StatusBadge status={ticket.status} kind="ticket" />
                    </span>
                    <span className="truncate font-medium text-slate-900 dark:text-white">{ticket.subject}</span>
                    <span className="tabular text-xs text-slate-500 dark:text-slate-400">{formatDateTime(ticket.updated_at || ticket.created_at)}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className={cn(!activeId && "hidden lg:block")}>
              {activeId ? (
                <Conversation ticketId={activeId} onBack={() => setActiveId(null)} onChanged={loadTickets} />
              ) : (
                <div className="flex h-full min-h-[420px] items-center justify-center">
                  <EmptyState icon={LuMessageSquare} title={t("support_page.select_title")} text={t("support_page.select_text")} />
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      {!loading && tickets.length > 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <LuInbox className="h-4 w-4" />
          {t("support_page.response_time")}
        </p>
      )}

      <NewTicketModal
        open={creating}
        departments={departments}
        onClose={() => setCreating(false)}
        onCreated={(ticket) => {
          setCreating(false);
          loadTickets();
          setActiveId(ticket.id);
        }}
      />
    </>
  );
};

export default Support;
