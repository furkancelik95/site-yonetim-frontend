import { useState } from "react";
import { Link, useParams } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Building2, CalendarClock, CalendarDays, FileSignature, MessageSquare, Users } from "lucide-react";
import { get } from "../../api/client";
import { usePlatformMutation } from "../../api/platformHooks";
import type { Page, Schemas } from "../../api/types";
import { Avatar, Badge, ConfirmButton, Empty, ErrorState, Field, FormError, Kpi, Loading, PageHead, Pager, Segmented, SubmitButton, fieldError } from "../../components/ui";
import { formatDate, formatDateTime, formatInt, todayIso } from "../../lib/format";
import { useUrlState } from "../../lib/hooks";
import { PP, usePlatformCan } from "../../site/platformAccess";

type Customer = Schemas["CustomerDetailOut"];
type Meeting = Schemas["CustomerMeetingOut"];
type Terms = Schemas["ContractTermsOut"];

/** Sözleşme bitişine kalan süre; renk tek başına anlam taşımaz, metin de yazar. */
function DaysLeft({ days }: { days: number | null }) {
  if (days === null) return null;
  if (days < 0) return <Badge tone="danger">{Math.abs(days)} gün önce bitti</Badge>;
  if (days === 0) return <Badge tone="danger">Bugün bitiyor</Badge>;
  return <Badge tone={days <= 30 ? "warn" : "muted"}>{days} gün kaldı</Badge>;
}

/** Sözleşme tarihleri (B-PY-06): PUT /platform/sites/{id}/contract */
function ContractButton({ siteId, siteName, start, end }: { siteId: string; siteName: string; start: string | null; end: string | null }) {
  const [f, setF] = useState({ start: start ?? "", end: end ?? "" });
  const m = usePlatformMutation<Schemas["SiteContractIn"], unknown>("PUT", `/sites/${siteId}/contract`);
  return (
    <ConfirmButton className="btn btn--ghost btn--sm" title={`${siteName} — sözleşme tarihleri`} confirmLabel="Kaydet"
      onOpen={() => { setF({ start: start ?? "", end: end ?? "" }); m.reset(); }}
      body={
        <div className="grid grid--2">
          <Field label="Başlangıç" error={fieldError(m.error, "contract_start_date")}>{(p) => <input {...p} className="field__input" type="date" value={f.start} onChange={(e) => setF((x) => ({ ...x, start: e.target.value }))} />}</Field>
          <Field label="Bitiş" hint="Bitişe 30 gün kala uyarı listesine girer" error={fieldError(m.error, "contract_end_date")}>{(p) => <input {...p} className="field__input" type="date" min={f.start || undefined} value={f.end} onChange={(e) => setF((x) => ({ ...x, end: e.target.value }))} />}</Field>
        </div>
      }
      onConfirm={() => m.mutateAsync({ contract_start_date: f.start || null, contract_end_date: f.end || null })}>
      <FileSignature aria-hidden="true" /> Sözleşme
    </ConfirmButton>
  );
}

const range = (t: Terms) => (t.start_date || t.end_date ? `${t.start_date ? formatDate(t.start_date) : "—"} – ${t.end_date ? formatDate(t.end_date) : "süresiz"}` : null);

/** Müşteri ayrıntısı (B-PY-02): siteleri, planı, sözleşmeleri, ilgili kişileri ve görüşmeleri. */
export function CustomerDetailPage() {
  const { customerId = "" } = useParams();
  const can = usePlatformCan();
  const q = useQuery({ queryKey: ["platform", "customer", customerId], queryFn: () => get<Customer>(`/platform/customers/${customerId}`) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const c = q.data;
  const manage = can(PP.customersManage);
  return (
    <div className="stack">
      <PageHead title={c.name} subtitle={c.tax_number ? `Vergi no ${c.tax_number}` : "Müşteri"}
        actions={<><Link className="btn" to="/yonetim">Genel bakış</Link>{manage && <Link className="btn btn--primary" to={`/yonetim/site-ac?musteri=${c.organization_id}`}>Site aç</Link>}</>} />
      <div className="grid grid--kpi rise">
        <Kpi label="Site" icon={<Building2 aria-hidden="true" />} value={formatInt(c.sites.length)} />
        <Kpi label="Bağımsız bölüm" tone="accent" icon={<Users aria-hidden="true" />} value={formatInt(c.unit_count)} />
        <Kpi label="Plan" icon={<FileSignature aria-hidden="true" />} small value={c.plan?.name ?? "—"} note={c.plan?.support_tier_label} />
        <Kpi label="Sonraki görüşme" icon={<CalendarDays aria-hidden="true" />} small value={c.next_meeting_on ? formatDate(c.next_meeting_on) : "Planlanmadı"} note={c.last_meeting ? `son görüşme ${formatDate(c.last_meeting.met_on)}` : "görüşme kaydı yok"} />
      </div>

      <div className="card">
        <div className="card__head"><span className="card__icon card__icon--accent"><Building2 aria-hidden="true" /></span><span className="card__title">Siteler ve sözleşmeler</span></div>
        <div className="card__body card__body--flush">
          {c.sites.length === 0 ? <Empty title="Bu müşterinin sitesi yok" icon={<Building2 aria-hidden="true" />} /> : (
            <div className="table-wrap">
              <table className="data">
                <caption className="visually-hidden">Müşterinin siteleri, planları ve sözleşme tarihleri</caption>
                <thead><tr><th scope="col">Site</th><th scope="col">Plan</th><th scope="col" className="right">Bölüm</th><th scope="col">Sözleşme</th>{manage && <th scope="col"><span className="visually-hidden">İşlem</span></th>}</tr></thead>
                <tbody>
                  {c.sites.map((s) => (
                    <tr key={s.id}>
                      <td><div className="cell-main">{s.name}</div><div className="cell-sub"><span className="mono">{s.slug}</span>{s.lifecycle_status === "setup" && " · Kurulumda"}</div></td>
                      <td>{s.plan ? <Badge tone="info">{s.plan.name}</Badge> : <span className="subtle">—</span>}</td>
                      <td className="right num">{formatInt(s.units)}{s.over_cap && <> <Badge tone="danger">Aşıldı</Badge></>}</td>
                      <td className="small">{range(s.contract) ?? <span className="subtle">Girilmedi</span>} <DaysLeft days={s.contract.days_left} /></td>
                      {manage && <td><div className="row" style={{ justifyContent: "flex-end" }}><ContractButton siteId={s.id} siteName={s.name} start={s.contract.start_date} end={s.contract.end_date} /></div></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card__head"><span className="card__icon"><Users aria-hidden="true" /></span><span className="card__title">İlgili kişiler</span></div>
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          {c.contacts.length === 0 ? <span className="small muted">Kayıtlı kişi yok.</span> : c.contacts.map((x) => (
            <div key={x.user_id} className="cell-person"><Avatar name={x.full_name} size="sm" soft /><div><div className="cell-main">{x.full_name} {!x.is_active && <Badge>Pasif</Badge>}</div><div className="cell-sub">{x.role}{x.email ? ` · ${x.email}` : ""}</div></div></div>
          ))}
        </div>
      </div>

      <Meetings customerId={c.organization_id} manage={manage} />
    </div>
  );
}

/** Görüşme kayıtları (B-PY-03) */
function Meetings({ customerId, manage }: { customerId: string; manage: boolean }) {
  const [page, setPage] = useState(1);
  const empty = () => ({ met_on: todayIso(), note: "", next_meeting_on: "" });
  const [f, setF] = useState(empty);
  const q = useQuery({ queryKey: ["platform", "customer", customerId, "meetings", page], queryFn: () => get<Page<Meeting>>(`/platform/customers/${customerId}/meetings`, { page, page_size: 20 }), placeholderData: keepPreviousData });
  const m = usePlatformMutation<Schemas["CustomerMeetingIn"], Meeting>("POST", `/customers/${customerId}/meetings`, { onSuccess: () => { setF(empty()); setPage(1); } });
  return (
    <div className="card">
      <div className="card__head"><span className="card__icon card__icon--accent"><MessageSquare aria-hidden="true" /></span><span className="card__title">Görüşmeler</span>{q.data && <span className="card__meta ml-auto">{q.data.total} kayıt</span>}</div>
      <div className="card__body stack" style={{ gap: "var(--s-4)" }}>
        {manage && (
          <form className="stack" style={{ gap: "var(--s-3)" }} noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ met_on: f.met_on, note: f.note.trim(), next_meeting_on: f.next_meeting_on || null }); }}>
            <FormError error={m.error} />
            <div className="grid grid--2">
              <Field label="Görüşme tarihi" required error={fieldError(m.error, "met_on")}>{(p) => <input {...p} className="field__input" type="date" max={todayIso()} value={f.met_on} onChange={(e) => setF((x) => ({ ...x, met_on: e.target.value }))} />}</Field>
              <Field label="Sonraki görüşme" hint="Takvimde görünür" error={fieldError(m.error, "next_meeting_on")}>{(p) => <input {...p} className="field__input" type="date" min={f.met_on || undefined} value={f.next_meeting_on} onChange={(e) => setF((x) => ({ ...x, next_meeting_on: e.target.value }))} />}</Field>
            </div>
            <Field label="Not" required error={fieldError(m.error, "note")}>{(p) => <textarea {...p} className="field__input" rows={3} maxLength={2000} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />}</Field>
            <div><SubmitButton busy={m.isPending} disabled={!f.met_on || f.note.trim().length < 3}>Görüşmeyi kaydet</SubmitButton></div>
          </form>
        )}
        {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? <Empty title="Görüşme kaydı yok" icon={<MessageSquare aria-hidden="true" />} /> : (
          <ul className="session-list" aria-label="Görüşme kayıtları">
            {q.data.items.map((x) => (
              <li key={x.id}>
                <span className="strong nowrap">{formatDate(x.met_on)}</span>
                <span style={{ flex: 1, minWidth: "14rem", whiteSpace: "pre-wrap" }}>{x.note}</span>
                <span className="session-list__meta">{x.created_by}, {formatDateTime(x.created_at)}{x.next_meeting_on && ` · sonraki ${formatDate(x.next_meeting_on)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {q.data && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={setPage} /></div>}
    </div>
  );
}

/** Sözleşme takibi: bitişe yaklaşan sözleşmeler (B-PY-06) ve görüşme takvimi (B-PY-03). */
export function CustomerFollowUpPage() {
  const [s, set] = useUrlState({ sekme: "sozlesme" });
  return (
    <div className="stack">
      <PageHead title="Müşteri takibi" subtitle="Bitişe yaklaşan sözleşmeler ve planlanan görüşmeler." />
      <Segmented label="Görünüm" value={s.sekme} onChange={(v) => set({ sekme: v })} options={[{ value: "sozlesme", label: "Sözleşme bitişleri" }, { value: "takvim", label: "Görüşme takvimi" }]} />
      {s.sekme === "takvim" ? <Calendar /> : <Expiring />}
    </div>
  );
}

function Expiring() {
  const manage = usePlatformCan()(PP.customersManage);
  const [s, set] = useUrlState({ gun: "30", gecmis: "1", page: "1" });
  const q = useQuery({
    queryKey: ["platform", "contracts-expiring", s.gun, s.gecmis, s.page],
    queryFn: () => get<Schemas["ExpiringContractPage"]>("/platform/contracts/expiring", { days: s.gun, include_expired: s.gecmis === "1", page: s.page, page_size: 50 }),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="card">
      <div className="card__head">
        <span className="card__icon card__icon--warn"><FileSignature aria-hidden="true" /></span>
        <div><div className="card__title">Sözleşme bitişleri</div>{q.data && <div className="card__meta">{q.data.total} sözleşme</div>}</div>
        <div className="card__tools">
          <div className="field"><label className="field__label" htmlFor="ex-gun">Süre</label><select id="ex-gun" className="field__input" value={s.gun} onChange={(e) => set({ gun: e.target.value })}>{["30", "60", "90", "180", "365"].map((d) => <option key={d} value={d}>{d} gün içinde</option>)}</select></div>
          <label className="check"><input type="checkbox" checked={s.gecmis === "1"} onChange={(e) => set({ gecmis: e.target.checked ? "1" : "0" })} /> Süresi geçenler de</label>
        </div>
      </div>
      <div className="card__body card__body--flush">
        {q.isPending ? <Loading /> : q.isError ? <div className="card__body"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div> : q.data.items.length === 0 ? <Empty title="Bu sürede biten sözleşme yok" icon={<FileSignature aria-hidden="true" />}>Sözleşme tarihi müşteri ayrıntısından girilir.</Empty> : (
          <div className="table-wrap">
            <table className="data">
              <caption className="visually-hidden">Bitişe yaklaşan sözleşmeler</caption>
              <thead><tr><th scope="col">Site</th><th scope="col">Müşteri</th><th scope="col">Plan</th><th scope="col">Bitiş</th><th scope="col">Kalan</th>{manage && <th scope="col"><span className="visually-hidden">İşlem</span></th>}</tr></thead>
              <tbody>
                {q.data.items.map((x) => (
                  <tr key={x.site_id}>
                    <td className="cell-main">{x.site_name}</td>
                    <td className="small">{x.organization_id ? <Link to={`/yonetim/musteriler/${x.organization_id}`}>{x.organization_name}</Link> : "Bağımsız site"}</td>
                    <td className="small">{x.plan_name ?? "—"}</td>
                    <td className="small nowrap">{formatDate(x.contract_end_date)}</td>
                    <td><DaysLeft days={x.days_left} /></td>
                    {manage && <td><div className="row" style={{ justifyContent: "flex-end" }}><ContractButton siteId={x.site_id} siteName={x.site_name} start={x.contract_start_date} end={x.contract_end_date} /></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {q.data && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={(p) => set({ page: String(p) })} /></div>}
    </div>
  );
}

function Calendar() {
  const [s, set] = useUrlState({ from: "", to: "", page: "1" });
  const q = useQuery({
    queryKey: ["platform", "meetings-calendar", s.from, s.to, s.page],
    queryFn: () => get<Page<Schemas["CalendarItemOut"]>>("/platform/meetings/calendar", { from: s.from || undefined, to: s.to || undefined, page: s.page, page_size: 50 }),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="card">
      <div className="card__head">
        <span className="card__icon card__icon--accent"><CalendarClock aria-hidden="true" /></span>
        <div><div className="card__title">Planlanan görüşmeler</div>{q.data && <div className="card__meta">{q.data.total} görüşme</div>}</div>
        <div className="card__tools">
          <div className="field"><label className="field__label" htmlFor="cal-from">Başlangıç</label><input id="cal-from" className="field__input" type="date" value={s.from} onChange={(e) => set({ from: e.target.value })} /></div>
          <div className="field"><label className="field__label" htmlFor="cal-to">Bitiş</label><input id="cal-to" className="field__input" type="date" value={s.to} onChange={(e) => set({ to: e.target.value })} /></div>
        </div>
      </div>
      <div className="card__body card__body--flush">
        {q.isPending ? <Loading /> : q.isError ? <div className="card__body"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div> : q.data.items.length === 0 ? <Empty title="Planlanan görüşme yok" icon={<CalendarDays aria-hidden="true" />}>Görüşme kaydederken "sonraki görüşme" tarihi girilince burada görünür.</Empty> : (
          <div className="table-wrap">
            <table className="data">
              <caption className="visually-hidden">Planlanan müşteri görüşmeleri</caption>
              <thead><tr><th scope="col">Tarih</th><th scope="col">Müşteri</th><th scope="col">Son görüşme</th></tr></thead>
              <tbody>
                {q.data.items.map((x) => (
                  <tr key={x.meeting_id}>
                    <td className="nowrap"><span className="strong">{formatDate(x.next_meeting_on)}</span> {x.overdue && <Badge tone="danger">Gecikti</Badge>}</td>
                    <td><Link to={`/yonetim/musteriler/${x.organization_id}`}>{x.organization_name}</Link></td>
                    <td className="small">{formatDate(x.last_met_on)} · {x.last_note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {q.data && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={(p) => set({ page: String(p) })} /></div>}
    </div>
  );
}
