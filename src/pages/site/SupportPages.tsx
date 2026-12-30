import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BookOpen, Clock, LifeBuoy, MessageSquare, ShieldCheck, Smile, ThumbsDown, ThumbsUp } from "lucide-react";
import { useLocation } from "react-router";
import { api, get } from "../../api/client";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import { Alert, Badge, ConfirmButton, Empty, ErrorState, Field, FormError, Kpi, Loading, PageHead, Segmented, SubmitButton, fieldError } from "../../components/ui";
import { ViewAsSettingsCard } from "../../components/ViewAs";
import { formatDateTime } from "../../lib/format";
import { useUrlState } from "../../lib/hooks";
import { P, useSite } from "../../site/SiteContext";

import type { Page, Schemas } from "../../api/types";

/** Sayfalı listeyi (en çok 200) düz dizi olarak okur. */
export async function getItems<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T[]> {
  return (await get<Page<T>>(path, { ...query, page_size: 200 })).items;
}

function useSiteItems<T>(path: string) {
  const { site } = useSite();
  return useQuery({ queryKey: ["site", site.slug, path, "items"], queryFn: () => getItems<T>(`/sites/${site.slug}${path}`), placeholderData: keepPreviousData });
}

export type TicketSummary = Schemas["TicketSummaryOut"];
/** Bilet özeti (açık, SLA aşımı, ilk yanıtı geciken, kritik): veritabanında sayılır, sayfadan ve süzgeçten bağımsız.
 * Site paneli ile platform aynı sayıyı gösterir. */
export async function getTicketSummary(path: string): Promise<TicketSummary> {
  return (await get<Page<Ticket> & { summary: TicketSummary }>(path, { page_size: 1 })).summary;
}

/** Servis isteği 82–84'teki şekiller. */
export interface Ticket { id: string; number: string; kind: string; kind_label: string; assigned_to_id: string | null; assigned_to_name: string | null; site_slug: string; site_name: string; category: string; priority: string; title: string; context: { path: string; app_version: string; user_agent: string; correlation_id: string }; status: string; messages: { by: string; side: string; body: string; at: string }[]; created_by: string; created_at: string; first_response_at: string | null; resolved_at: string | null; sla: { first_due: string; resolve_due: string; first_breached: boolean; resolve_breached: boolean; /** ilk yanıt ya da çözüm hedefi aşıldı — tek tanım */ breached: boolean } }
export interface Article { id: string; title: string; body: string; audience: string; screens: string[]; helpful: number; not_helpful: number; updated_at: string; updated_by: string }
export interface Session { id: string; site_slug: string; site_name: string; reason: string; hours: number; requested_by: string; requested_at: string; status: string; decided_by: string | null; decided_at: string | null; ends_at: string | null; reject_reason: string | null }

export const T_CAT: Record<string, string> = { login: "Giriş", payment: "Ödeme", finance: "Finans hesabı", import: "Veri aktarımı", security: "Güvenlik modu", other: "Diğer" };
/** Bilet türü (A-DS-01): hangi ekibin baktığını belirler; kategori (konu) ayrıdır. */
export const T_KIND: Record<string, string> = { software: "Yazılım", process: "Süreç desteği", other: "Diğer" };
export const T_PRI: Record<string, [string, "danger" | "warn" | "muted"]> = { critical: ["Kritik", "danger"], high: ["Yüksek", "warn"], normal: ["Normal", "muted"] };
export const T_ST: Record<string, [string, "info" | "warn" | "ok" | "muted"]> = { open: ["Açık", "info"], answered: ["Yanıtlandı", "warn"], waiting_customer: ["Yanıtınız bekleniyor", "warn"], resolved: ["Çözüldü", "ok"], closed: ["Kapandı", "muted"] };
/** Platform destek ekibinin bakışı: "bekleniyor" müşterinin yanıtıdır. */
export const T_ST_PLATFORM: typeof T_ST = { ...T_ST, waiting_customer: ["Müşteri yanıtı bekleniyor", "warn"] };
export const S_ST: Record<string, [string, "warn" | "danger" | "muted" | "info"]> = { pending: ["Onay bekliyor", "warn"], active: ["Aktif", "danger"], rejected: ["Reddedildi", "muted"], expired: ["Sona erdi", "muted"] };
const tabs = (items: [string, string][], v: string, set: (k: string) => void, label: string) => (
  <Segmented label={label} value={v} onChange={set} options={items.map(([k, l]) => ({ value: k, label: l }))} />
);

/** Destek (PYN-06 müşteri, PYN-04 onay): destek biletleri ve destek oturumu talepleri. */
export function SupportPage() {
  const { can } = useSite();
  const [s, set] = useUrlState({ sekme: "bilet" });
  const sess = useSiteItems<Session>("/support-sessions");
  const pending = (sess.data ?? []).filter((x) => x.status === "pending").length;
  return (
    <div className="stack">
      <PageHead title="Destek" subtitle="Platform desteğine ekran bağlamıyla bilet açın. Destek ekibi verinize yalnız sizin onayınızla, süreli ve salt okunur erişir." />
      <SupportKpis sessions={sess.data} />
      {tabs([["bilet", "Destek biletleri"], ["oturum", `Destek oturumları${pending ? ` (${pending})` : ""}`]], s.sekme, (k) => set({ sekme: k }), "Destek")}
      {s.sekme === "oturum" ? <>{can(P.membersManage) && <ViewAsSettingsCard />}<Sessions canDecide={can(P.membersManage)} /></> : <Tickets />}
    </div>
  );
}

/** Bant altı göstergeler: biletlerin durumu (liste ile aynı sorgu) ve destek oturumu talepleri. */
function SupportKpis({ sessions }: { sessions: Session[] | undefined }) {
  const { site } = useSite();
  const q = useSiteItems<Ticket>("/support-tickets");
  const sum = useQuery({ queryKey: ["site", site.slug, "/support-tickets", "summary"], queryFn: () => getTicketSummary(`/sites/${site.slug}/support-tickets`) });
  if (q.isError || sum.isError) return null;
  if (!q.data || !sum.data || !sessions) return <div className="grid grid--kpi">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton skel__kpi" />)}</div>;
  const openCount = sum.data.open;
  const waiting = q.data.filter((t) => t.status === "waiting_customer").length;
  const breached = sum.data.sla_breached;
  const pendingS = sessions.filter((s) => s.status === "pending").length;
  const activeS = sessions.filter((s) => s.status === "active").length;
  return (
    <div className="grid grid--kpi rise">
      <Kpi label="Açık bilet" tone={openCount > 0 ? "accent" : undefined} icon={<LifeBuoy aria-hidden="true" />} value={openCount} note={`${q.data.length} biletten`} />
      <Kpi label="Yanıtınız bekleniyor" tone={waiting > 0 ? "warn" : undefined} icon={<MessageSquare aria-hidden="true" />} value={waiting} note="destek ekibi sizden bilgi istedi" />
      <Kpi label="SLA aşımı" tone={breached > 0 ? "danger" : "ok"} icon={<Clock aria-hidden="true" />} value={breached} note="açık biletlerde süre aşıldı" />
      <Kpi label="Destek oturumu" tone={activeS > 0 ? "danger" : pendingS > 0 ? "warn" : undefined} icon={<ShieldCheck aria-hidden="true" />} value={activeS > 0 ? `${activeS} aktif` : pendingS} small={activeS > 0} note={pendingS > 0 ? `${pendingS} talep onayınızı bekliyor` : "onay bekleyen talep yok"} />
    </div>
  );
}

function Tickets() {
  const location = useLocation();
  const [s] = useUrlState({ ekran: "" });
  const q = useSiteItems<Ticket>("/support-tickets");
  const [f, setF] = useState({ title: "", body: "", category: "other", priority: "normal", kind: "process" });
  const m = useSiteMutation<Record<string, unknown>, Ticket>("POST", "/support-tickets", { onSuccess: () => setF({ title: "", body: "", category: "other", priority: "normal", kind: "process" }) });
  // Bağlam: ?ekran= ya da menüden gelinen sayfa (AppShell Destek bağlantısı state.from taşır); yoksa bu sayfa
  const from = (location.state as { from?: string } | null)?.from;
  const ctx = { path: s.ekran || from || location.pathname, app_version: "web", user_agent: navigator.userAgent };
  return (
    <div className="stack">
      <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ ...f, context: ctx }); }}>
        <div className="card__head"><span className="card__icon"><LifeBuoy aria-hidden="true" /></span><span className="card__title">Yeni destek bileti</span></div>
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          <FormError error={m.error} />
          <div className="grid grid--kpi">
            <Field label="Tür" hint="Bilete hangi ekibin bakacağını belirler" error={fieldError(m.error, "kind")}>{(p) => <select {...p} className="field__input" value={f.kind} onChange={(e) => setF((x) => ({ ...x, kind: e.target.value }))}><option value="process">Süreç desteği (kullanım, iş akışı)</option><option value="software">Yazılım (hata, yeni özellik)</option><option value="other">Diğer</option></select>}</Field>
            <Field label="Kategori" error={fieldError(m.error, "category")}>{(p) => <select {...p} className="field__input" value={f.category} onChange={(e) => setF((x) => ({ ...x, category: e.target.value }))}>{Object.entries(T_CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}</Field>
            <Field label="Öncelik" hint="Kritik: tahsilat/giriş tamamen duruyor" error={fieldError(m.error, "priority")}>{(p) => <select {...p} className="field__input" value={f.priority} onChange={(e) => setF((x) => ({ ...x, priority: e.target.value }))}>{Object.entries(T_PRI).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>}</Field>
          </div>
          <Field label="Konu" required error={fieldError(m.error, "title")}>{(p) => <input {...p} className="field__input" maxLength={120} value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} />}</Field>
          <Field label="Açıklama" required error={fieldError(m.error, "body")}>{(p) => <textarea {...p} className="field__input" rows={4} maxLength={4000} value={f.body} onChange={(e) => setF((x) => ({ ...x, body: e.target.value }))} />}</Field>
          <p className="xs muted mb-0">Otomatik eklenir: ekran ({ctx.path}), tesis, uygulama sürümü, tarayıcı ve izleme kimliği. Ek dosya belge deposuyla.</p>
        </div>
        <div className="card__foot"><SubmitButton busy={m.isPending}>Bileti aç</SubmitButton></div>
      </form>
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} /> : q.data.length === 0 ? <Empty title="Bilet yok" /> : q.data.map((t) => <TicketCard key={t.id} t={t} />)}
    </div>
  );
}

function TicketCard({ t }: { t: Ticket }) {
  const [msg, setMsg] = useState("");
  const reply = useSiteMutation<{ body: string }, Ticket>("POST", `/support-tickets/${t.id}/messages`, { onSuccess: () => setMsg("") });
  const close = useSiteMutation<Record<string, never>, Ticket>("POST", `/support-tickets/${t.id}/close`);
  return (
    <details className="card" open={t.status === "waiting_customer" || t.status === "resolved"}>
      <summary className="card__head" style={{ cursor: "pointer" }}><span className="card__title">{t.number} · {t.title}</span><span className="card__meta">{T_KIND[t.kind] ?? t.kind_label} · {T_CAT[t.category]}</span><span className="ml-auto row" style={{ gap: 4 }}><Badge tone={T_PRI[t.priority]![1]}>{T_PRI[t.priority]![0]}</Badge><Badge tone={T_ST[t.status]![1]}>{T_ST[t.status]![0]}</Badge></span></summary>
      <div className="card__body stack" style={{ gap: "var(--s-2)" }}>
        {t.messages.map((x, i) => <div key={i} className={`msg${x.side === "support" ? " msg--support" : ""}`}><strong>{x.by}</strong> · {formatDateTime(x.at)}<div className="msg__body">{x.body}</div></div>)}
        <div className="xs muted">Bağlam: {t.context.path} · {t.context.correlation_id}</div>
        <FormError error={reply.error ?? close.error} />
        {t.status === "resolved" && <div className="row" style={{ gap: "var(--s-2)", flexWrap: "wrap" }}><button className="btn btn--primary btn--sm" type="button" disabled={close.isPending} onClick={() => close.mutate({})}>Sorun çözüldü, kapat</button><span className="small muted">Çözülmediyse aşağıdan yazın; bilet yeniden açılır.</span></div>}
        {t.status !== "closed" && <div className="row" style={{ gap: "var(--s-2)", alignItems: "flex-end", flexWrap: "wrap" }}><Field label="Yanıtınız">{(p) => <input {...p} className="field__input" value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field><button className="btn btn--sm" type="button" disabled={!msg.trim() || reply.isPending} onClick={() => reply.mutate({ body: msg })}>Gönder</button></div>}
      </div>
    </details>
  );
}

function Sessions({ canDecide }: { canDecide: boolean }) {
  const q = useSiteItems<Session>("/support-sessions");
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} />;
  if (q.data.length === 0) return <Empty title="Destek oturumu talebi yok" />;
  return <div className="stack">{q.data.map((s) => <SessionCard key={s.id} s={s} canDecide={canDecide} />)}</div>;
}
function SessionCard({ s, canDecide }: { s: Session; canDecide: boolean }) {
  const [reason, setReason] = useState("");
  const ok = useSiteMutation<Record<string, never>, Session>("POST", `/support-sessions/${s.id}/approve`);
  const no = useSiteMutation<{ reason: string }, Session>("POST", `/support-sessions/${s.id}/reject`);
  const end = useSiteMutation<Record<string, never>, Session>("POST", `/support-sessions/${s.id}/end`);
  return (
    <div className="card" style={{ borderColor: s.status === "pending" ? "var(--warn-line)" : s.status === "active" ? "var(--danger-line)" : undefined }}>
      <div className="card__head"><span className="card__title">{s.requested_by} · {s.hours} saat</span><span className="card__meta">{formatDateTime(s.requested_at)}</span><span className="ml-auto"><Badge tone={S_ST[s.status]![1]}>{S_ST[s.status]![0]}</Badge></span></div>
      <div className="card__body stack" style={{ gap: "var(--s-2)" }}>
        <div className="small">Gerekçe: {s.reason}</div>
        {s.status === "active" && <div className="small">Bitiş: {formatDateTime(s.ends_at)} · onaylayan {s.decided_by}</div>}
        {s.status === "rejected" && <div className="small muted">{s.decided_by}{s.reject_reason && `: ${s.reject_reason}`}</div>}
        <FormError error={ok.error ?? no.error ?? end.error} />
        {s.status === "pending" && (canDecide ? (
          <div className="row" style={{ gap: "var(--s-2)", flexWrap: "wrap" }}>
            <ConfirmButton className="btn btn--primary btn--sm" title="Destek oturumunu onayla" confirmLabel="Onayla" body={<p className="mb-0">Destek ekibi {s.hours} saat boyunca verinizi <strong>salt okunur</strong> görebilir; tüm işlemler denetim kaydına "destek oturumu" olarak yazılır. Süre dolunca oturum kendiliğinden kapanır.</p>} onConfirm={() => ok.mutateAsync({})}>Onayla</ConfirmButton>
            <ConfirmButton className="btn btn--sm" title="Reddet" confirmLabel="Reddet" body={<Field label="Gerekçe (isteğe bağlı)">{(p) => <input {...p} className="field__input" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>} onConfirm={() => no.mutateAsync({ reason })}>Reddet</ConfirmButton>
          </div>
        ) : <p className="small muted mb-0">Onayı kullanıcı yönetimi yetkisi olan yönetici verir.</p>)}
        {s.status === "active" && canDecide && <div><button className="btn btn--sm" type="button" disabled={end.isPending} onClick={() => end.mutate({})}>Oturumu şimdi bitir</button></div>}
      </div>
    </div>
  );
}

/** Aktif destek oturumu bandı (her site ekranında). */
export function SupportSessionBanner() {
  const { can } = useSite();
  const s = useSiteGet<Session | null>("/support-sessions/active", undefined, { refetchInterval: 60000 });
  if (!s.data) return null;
  // Bitirme yalnız kullanıcı yönetimi yetkisiyle (Destek » Oturumlar, SessionCard ile aynı izin)
  return <Alert tone="warn" title="Destek oturumu aktif">Platform destek ekibi ({s.data.requested_by}) {formatDateTime(s.data.ends_at)} saatine kadar verinizi salt okunur görebilir.{can(P.membersManage) ? " Destek ekranından bitirebilirsiniz." : ""}</Alert>;
}

// ===================================================================== 83 Yardım
/** Yardım ve bilgi bankası (PYN-06): rol ve ekrana göre makaleler, "faydalı mı?" geri bildirimi. */
export function HelpCenterPage() {
  const [s, set] = useUrlState({ q: "", ekran: "" });
  const q = useQuery({ queryKey: ["kb", s.q, s.ekran], queryFn: () => getItems<Article>("/knowledge-articles", { q: s.q || undefined, screen: s.ekran || undefined, audience: "staff" }) });
  // Göstergeler süzgeçsiz listeden; arama boşken q ile aynı sorgu
  const all = useQuery({ queryKey: ["kb", "", ""], queryFn: () => getItems<Article>("/knowledge-articles", { q: undefined, screen: undefined, audience: "staff" }) });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<unknown>(null);
  async function fb(id: string, helpful: boolean) { setErr(null); try { await api("POST", `/knowledge-articles/${id}/feedback`, { body: { helpful } }); setSent((x) => ({ ...x, [id]: true })); } catch (e) { setErr(e); } }
  return (
    <div className="stack">
      <PageHead title="Yardım" subtitle="Ekranlarla ilgili kısa rehberler. Bulamadığınız konu için Destek'ten bilet açın." />
      {all.isError ? null : !all.data ? (
        <div className="grid grid--kpi">{[0, 1, 2].map((i) => <div key={i} className="skeleton skel__kpi" />)}</div>
      ) : (() => {
        const yes = all.data.reduce((a, x) => a + x.helpful, 0);
        const no = all.data.reduce((a, x) => a + x.not_helpful, 0);
        return (
          <div className="grid grid--kpi rise">
            <Kpi label="Makale" tone="accent" icon={<BookOpen aria-hidden="true" />} value={all.data.length} note="personel için yazılmış rehber" />
            <Kpi label="Faydalı bulundu" tone="ok" icon={<ThumbsUp aria-hidden="true" />} value={yes} note={`${no} kez faydalı bulunmadı`} />
            <Kpi label="Memnuniyet" icon={<Smile aria-hidden="true" />} value={yes + no > 0 ? `%${Math.round((yes / (yes + no)) * 100)}` : "—"} note={yes + no > 0 ? `${yes + no} geri bildirimden` : "henüz geri bildirim yok"} />
          </div>
        );
      })()}
      <div className="filters">
        <div className="field"><label className="field__label" htmlFor="kb-q">Ara</label><input id="kb-q" className="field__input" type="search" value={s.q} onChange={(e) => set({ q: e.target.value })} /></div>
        {s.ekran && <div className="field"><span className="field__label">Ekran</span><button className="btn btn--sm" type="button" onClick={() => set({ ekran: "" })}>{s.ekran} ✕</button></div>}
      </div>
      <FormError error={err} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} /> : q.data.length === 0 ? <Empty title="Makale bulunamadı" icon={<BookOpen aria-hidden="true" />} /> : q.data.map((a) => (
        <details key={a.id} className="card"><summary className="card__head" style={{ cursor: "pointer" }}><span className="card__icon card__icon--accent"><BookOpen aria-hidden="true" /></span><span className="card__title">{a.title}</span><span className="card__meta ml-auto">{formatDateTime(a.updated_at)}</span></summary>
          <div className="card__body stack" style={{ gap: "var(--s-2)" }}>
            <p className="mb-0" style={{ whiteSpace: "pre-wrap" }}>{a.body}</p>
            {sent[a.id] ? <div className="small muted">Teşekkürler.</div> : <div className="row" style={{ gap: "var(--s-2)", alignItems: "center" }}><span className="small">Faydalı mı?</span><button className="btn btn--sm" type="button" aria-label="Faydalı" onClick={() => fb(a.id, true)}><ThumbsUp aria-hidden="true" /> Evet</button><button className="btn btn--sm" type="button" aria-label="Faydalı değil" onClick={() => fb(a.id, false)}><ThumbsDown aria-hidden="true" /> Hayır</button></div>}
          </div>
        </details>
      ))}
    </div>
  );
}
