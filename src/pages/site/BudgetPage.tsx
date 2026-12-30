import { useState, type FormEvent, type ReactNode } from "react";
import { Ban, CalendarDays, Flag, GitBranch, ListChecks, Pencil, PieChart, Plus, Receipt, ReceiptText, Trash2 } from "lucide-react";
import { Donut } from "../../components/charts";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { Page, Schemas } from "../../api/types";
import { Alert, Badge, ConfirmButton, Empty, ErrorState, Field, FormError, Kpi, Loading, Money, PageHead, SubmitButton, fieldError } from "../../components/ui";
import { formatDate, formatMoney, formatMoneyShort, parseMoneyInput, todayIso } from "../../lib/format";
import { useUrlState } from "../../lib/hooks";
import { allocationKind, budgetRejectReason, budgetStatus, budgetTone, frequency, payerRule, scopeKind } from "../../lib/labels";
import { P, useSite } from "../../site/SiteContext";
import { Link } from "react-router";
import { AnnualBudget } from "./AnnualBudget";
import { ScopePicker, type Scope, type ScopeKind } from "../../components/ScopePicker";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const REJECT_REASONS = ["mistake", "wrong_entry", "resident_objection", "other"];

type Plan = Schemas["BudgetPlanOut"];
type PlanDetail = Schemas["BudgetPlanDetail"];
type Item = Schemas["BudgetItemOut"];
type Category = Schemas["ExpenseCategoryOut"];
type ChargeType = Schemas["ChargeTypeOut"];
type Rule = Schemas["AllocationRuleOut"];

export function BudgetPage() {
  const { can } = useSite();
  const [s, set] = useUrlState({ plan: "", sekme: "proje", yil: "", butce: "", ay: "" });
  const plans = useSiteGet<Page<Plan>>("/budget-plans", { page_size: 50 });
  // Geçerli proje (tahakkukun kaynağı) backend'den: kesinleşmiş yoksa 404 → en yeni proje açılır
  const current = useSiteGet<PlanDetail>("/budget-plans/current");
  const [creating, setCreating] = useState(false);
  const tabs: [string, string][] = [["proje", "İşletme projesi"], ["butce", "Bütçe ve gerçekleşme"]];
  const tabBar = (
    <div className="tabs" role="tablist" aria-label="İşletme projesi ve bütçe">
      {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={s.sekme === k} className="tabs__tab" onClick={() => set({ sekme: k })}>{l}</button>)}
    </div>
  );
  if (s.sekme === "butce") {
    return (
      <div className="stack">
        <PageHead title="Bütçe ve gerçekleşme" subtitle="Gider kategorisi × ay yıllık bütçe ve gerçekleşen gider. Eşiğe yaklaşan kategori sarı, aşan kırmızı görünür (FIN-17).">
          {tabBar}
        </PageHead>
        <AnnualBudget s={s} set={set} canManage={can(P.budgetManage)} />
      </div>
    );
  }
  const list = plans.data?.items ?? [];
  const currentId = current.data?.id;
  const selectedId = s.plan || currentId || list[0]?.id || "";
  // Geçerli proje sorgusu bitmeden varsayılan seçilmesin (önce taslak açılıp sonra değişmesin)
  const waiting = !s.plan && current.isPending;

  return (
    <div className="stack">
      <PageHead
        title="İşletme projesi"
        subtitle="Yıllık gider tahmini ve dağıtım kuralları. Aylık tahakkuk buradaki kalemlerden hesaplanır (KMK m.37)."
        actions={
          <>
            {list.length > 1 && (
              <select className="field__input fin-plan-sel" aria-label="İşletme projesi" value={selectedId} onChange={(e) => set({ plan: e.target.value })}>
                {list.map((p) => <option key={p.id} value={p.id}>{p.name}{(p.version ?? 1) > 1 && ` (${p.version}. sürüm)`} — {budgetStatus(p.status)}{p.id === currentId ? " (geçerli)" : ""}</option>)}
              </select>
            )}
            {can(P.budgetManage) && <button className="btn" type="button" onClick={() => setCreating((v) => !v)} aria-expanded={creating}><Plus aria-hidden="true" /> Yeni proje</button>}
          </>
        }
      >
        {tabBar}
      </PageHead>

      {plans.isPending || waiting ? (
        <>
          <div className="grid grid--kpi">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton skel__kpi" />)}</div>
          <Loading />
        </>
      ) : plans.isError ? (
        <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
      ) : list.length === 0 ? (
        <>
          {creating && <NewPlanForm onDone={(id) => { setCreating(false); if (id) set({ plan: id }); }} />}
          <div className="card"><Empty title="Henüz işletme projesi yok" icon={<Receipt aria-hidden="true" />}>Yeni proje oluşturup kalemlerini ekleyin.</Empty></div>
        </>
      ) : (
        selectedId && (
          <PlanView
            key={selectedId}
            id={selectedId}
            onOpen={(id) => set({ plan: id })}
            canManage={can(P.budgetManage)}
            newPlan={creating && <NewPlanForm onDone={(id) => { setCreating(false); if (id) set({ plan: id }); }} />}
          />
        )
      )}
    </div>
  );
}

function NewPlanForm({ onDone }: { onDone: (id?: string) => void }) {
  const year = new Date().getFullYear() + 1;
  const [f, setF] = useState({ fiscal_year: String(year), name: `${year} İşletme Projesi`, start_month: "1" });
  const m = useSiteMutation<{ fiscal_year: number; name: string; start_month: number }, PlanDetail>("POST", "/budget-plans", { onSuccess: (d) => onDone(d?.id) });
  return (
    <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ fiscal_year: Number(f.fiscal_year), name: f.name.trim(), start_month: Number(f.start_month) }); }}>
      <div className="card__head"><span className="card__title">Yeni işletme projesi (taslak)</span></div>
      <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
        <FormError error={m.error} />
        <div className="grid grid--kpi">
          <Field label="Mali yıl" required error={fieldError(m.error, "fiscal_year")}>
            {(p) => <input {...p} className="field__input" inputMode="numeric" value={f.fiscal_year} onChange={(e) => setF((x) => ({ ...x, fiscal_year: e.target.value }))} />}
          </Field>
          <Field label="Ad" required error={fieldError(m.error, "name")}>
            {(p) => <input {...p} className="field__input" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} />}
          </Field>
          <StartMonthField value={f.start_month} onChange={(v) => setF((x) => ({ ...x, start_month: v }))} error={fieldError(m.error, "start_month")} />
        </div>
      </div>
      <div className="card__foot row" style={{ gap: "var(--s-2)" }}>
        <SubmitButton busy={m.isPending} disabled={!f.name.trim()}>Oluştur</SubmitButton>
        <button className="btn btn--ghost" type="button" onClick={() => onDone()}>Vazgeç</button>
      </div>
    </form>
  );
}

/** Başlangıç ayı (C-10): yıl ortasında başlayan projede yıllık tutar kalan aylara bölünür. */
function StartMonthField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const left = 13 - Number(value);
  return (
    <Field label="Başlangıç ayı" error={error} hint={left === 12 ? "Yıllık tutar 12 aya bölünür." : `Yıllık tutar kalan ${left} aya bölünür; öncesinde tahakkuk yok.`}>
      {(p) => <select {...p} className="field__input" value={value} onChange={(e) => onChange(e.target.value)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}
    </Field>
  );
}

/** Taslağın adı ve başlangıç ayı; revizyonda aynı alanlar yeni sürüm için sorulur (B-IP-03). */
function PlanHeadForm({ plan, revise, onDone }: { plan: PlanDetail; revise?: boolean; onDone: (id?: string) => void }) {
  const [f, setF] = useState({ name: plan.name, start_month: String(plan.start_month ?? 1) });
  const m = useSiteMutation<{ name: string; start_month: number }, PlanDetail>(revise ? "POST" : "PATCH", revise ? `/budget-plans/${plan.id}/revise` : `/budget-plans/${plan.id}`, { onSuccess: (d) => onDone(d?.id) });
  return (
    <form className="card__body stack" style={{ gap: "var(--s-4)", borderBottom: "1px solid var(--line)", background: "var(--bg-inset)" }} noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ name: f.name.trim(), start_month: Number(f.start_month) }); }}>
      <div className="strong">{revise ? "Yeni sürüm oluştur" : "Proje bilgileri"}</div>
      {revise && <p className="small muted mb-0">Kalemler yeni bir taslağa kopyalanır; tebliğ ve itiraz süresi baştan işler.{plan.status === "finalized" && " Yeni sürüm kesinleşene kadar tahakkuk bu projeden kesilmeye devam eder; kesilmiş tahakkuklar değişmez."}</p>}
      <FormError error={m.error} />
      <div className="grid grid--2">
        <Field label="Ad" required error={fieldError(m.error, "name")}>{(p) => <input {...p} className="field__input" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} />}</Field>
        <StartMonthField value={f.start_month} onChange={(v) => setF((x) => ({ ...x, start_month: v }))} error={fieldError(m.error, "start_month")} />
      </div>
      <div className="row" style={{ gap: "var(--s-2)" }}>
        <SubmitButton busy={m.isPending} disabled={!f.name.trim()}>{revise ? "Yeni sürümü oluştur" : "Kaydet"}</SubmitButton>
        <button className="btn btn--ghost" type="button" onClick={() => onDone()}>Vazgeç</button>
      </div>
    </form>
  );
}

/** Projeyi reddet (B-IP-04): gerekçe ve açıklama zorunlu; reddedilen proje silinmez, revize edilir. */
function RejectForm({ plan, onDone }: { plan: PlanDetail; onDone: () => void }) {
  const [f, setF] = useState({ reason: "resident_objection", note: "" });
  const m = useSiteMutation<{ reason: string; note: string }, PlanDetail>("POST", `/budget-plans/${plan.id}/reject`, { onSuccess: onDone });
  return (
    <form className="card__body stack" style={{ gap: "var(--s-4)", borderBottom: "1px solid var(--line)", background: "var(--bg-inset)" }} noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ reason: f.reason, note: f.note.trim() }); }}>
      <div className="strong">Projeyi reddet</div>
      <p className="small muted mb-0">Reddedilen proje kesinleştirilemez ve silinmez. Düzeltmek için revize edip yeni sürüm oluşturursunuz.</p>
      <FormError error={m.error} />
      <div className="grid grid--2">
        <Field label="Gerekçe" required error={fieldError(m.error, "reason")}>{(p) => <select {...p} className="field__input" value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))}>{REJECT_REASONS.map((r) => <option key={r} value={r}>{budgetRejectReason(r)}</option>)}</select>}</Field>
        <Field label="Açıklama" required hint="En az 3 karakter" error={fieldError(m.error, "note")}>{(p) => <textarea {...p} className="field__input" rows={2} maxLength={500} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />}</Field>
      </div>
      <div className="row" style={{ gap: "var(--s-2)" }}>
        <SubmitButton busy={m.isPending} disabled={f.note.trim().length < 3}>Reddet</SubmitButton>
        <button className="btn btn--ghost" type="button" onClick={onDone}>Vazgeç</button>
      </div>
    </form>
  );
}

function PlanView({ id, canManage, newPlan, onOpen }: { id: string; canManage: boolean; newPlan?: ReactNode; onOpen: (id: string) => void }) {
  const { site } = useSite();
  const q = useSiteGet<PlanDetail>(`/budget-plans/${id}`);
  const cats = useSiteGet<Category[]>("/expense-categories");
  const types = useSiteGet<ChargeType[]>("/charge-types");
  const rules = useSiteGet<Rule[]>("/allocation-rules");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [form, setForm] = useState<"head" | "revise" | "reject" | null>(null);
  const [notifyOn, setNotifyOn] = useState(todayIso());
  const notify = useSiteMutation<{ notified_on: string }, PlanDetail>("POST", `/budget-plans/${id}/notify`);
  const finalize = useSiteMutation<Record<string, never>, PlanDetail>("POST", `/budget-plans/${id}/finalize`);
  const del = useSiteMutation<string, PlanDetail>("DELETE", (itemId) => `/budget-plans/${id}/items/${itemId}`);

  if (q.isPending) return <><div className="grid grid--kpi">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton skel__kpi" />)}</div>{newPlan}<Loading /></>;
  if (q.isError) return <>{newPlan}<ErrorState error={q.error} onRetry={() => q.refetch()} /></>;
  const p = q.data;
  const editable = canManage && p.status === "draft";
  const name = <T extends { id: string; name: string }>(list: T[] | undefined, x: string) => list?.find((i) => i.id === x)?.name ?? "—";

  return (
    <>
      <div className="grid grid--kpi rise">
        <Kpi label="Durum" icon={<Flag aria-hidden="true" />} value={<Badge tone={budgetTone(p.status)}>{budgetStatus(p.status)}</Badge>} small />
        <Kpi label="Yıllık toplam" tone="accent" icon={<ReceiptText aria-hidden="true" />} value={formatMoneyShort(p.total_annual_amount)} note={(p.start_month ?? 1) > 1 ? `${formatMoney(p.total_annual_amount)} · ${MONTHS[(p.start_month ?? 1) - 1]} ayından başlar` : formatMoney(p.total_annual_amount)} />
        <Kpi label="Kalem" icon={<ListChecks aria-hidden="true" />} value={p.item_count} />
        <Kpi label="Tebliğ / itiraz süresi" icon={<CalendarDays aria-hidden="true" />} small value={formatDate(p.notified_on)} note={p.objection_deadline ? `itiraz son günü ${formatDate(p.objection_deadline)}` : "henüz tebliğ edilmedi"} />
      </div>

      {canManage && p.status === "draft" && (
        <Alert tone="info" title="Taslak">
          Kalemler düzenlenebilir. Kat malikleri kuruluna kabul ettirildikten sonra tebliğ tarihini girin; itiraz süresi bitince kesinleştirin.
        </Alert>
      )}

      {p.status === "rejected" && (
        <Alert tone="danger" title={`Reddedildi: ${p.rejection_reason ? budgetRejectReason(p.rejection_reason) : ""}${p.rejected_on ? ` · ${formatDate(p.rejected_on)}` : ""}`}>
          <div>{p.rejection_note}</div>{!p.next_plan_id && canManage && <div>Düzeltmek için revize edin; kalemler yeni sürüme taşınır.</div>}
        </Alert>
      )}
      {(p.previous_plan_id || p.next_plan_id) && (
        <div className="row small" style={{ gap: "var(--s-3)" }}>
          <span className="muted">{p.version ?? 1}. sürüm</span>
          {p.previous_plan_id && <button className="btn btn--sm" type="button" onClick={() => onOpen(p.previous_plan_id!)}>Önceki sürüm</button>}
          {p.next_plan_id && <button className="btn btn--sm" type="button" onClick={() => onOpen(p.next_plan_id!)}>Yeni sürüm</button>}
        </div>
      )}

      {newPlan}

      <div className="card">
        <div className="card__head">
          <span className="card__icon card__icon--accent"><Receipt aria-hidden="true" /></span>
          <span className="card__title">{p.name}</span>
          <span className="row ml-auto" style={{ gap: "var(--s-2)" }}>
            {editable && <button className="btn btn--sm" type="button" onClick={() => { setEditing(null); setForm("head"); }}><Pencil aria-hidden="true" /> Bilgileri düzenle</button>}
            {editable && <button className="btn btn--sm" type="button" onClick={() => { setForm(null); setEditing("new"); }}><Plus aria-hidden="true" /> Kalem ekle</button>}
            {canManage && ["finalized", "rejected"].includes(p.status) && !p.next_plan_id && <button className="btn btn--sm" type="button" onClick={() => setForm("revise")}><GitBranch aria-hidden="true" /> Revize et</button>}
          </span>
        </div>
        {form === "head" && <PlanHeadForm plan={p} onDone={() => setForm(null)} />}
        {form === "revise" && <PlanHeadForm plan={p} revise onDone={(id) => { setForm(null); if (id) onOpen(id); }} />}
        {form === "reject" && <RejectForm plan={p} onDone={() => setForm(null)} />}
        {editing && (
          <ItemForm
            planId={p.id}
            item={editing === "new" ? null : editing}
            cats={cats.data ?? []}
            types={types.data ?? []}
            rules={rules.data ?? []}
            onDone={() => setEditing(null)}
          />
        )}
        <div className="card__body card__body--flush">
          {p.items.length === 0 ? (
            <Empty title="Kalem yok">Projeye gider kalemi ekleyin.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <caption className="visually-hidden">İşletme projesi kalemleri</caption>
                <thead>
                  <tr>
                    <th scope="col">Kalem</th>
                    <th scope="col">Dağıtım</th>
                    <th scope="col">Ödeyen</th>
                    <th scope="col">Sıklık</th>
                    <th scope="col" className="right">Dönem tutarı</th>
                    <th scope="col" className="right">Yıllık</th>
                    {editable && <th scope="col"><span className="visually-hidden">İşlem</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {p.items.map((i) => {
                    const rule = rules.data?.find((r) => r.id === i.allocation_rule_id);
                    const type = types.data?.find((t) => t.id === i.charge_type_id);
                    return (
                      <tr key={i.id}>
                        <td>
                          <div className="cell-main">{i.name}</div>
                          <div className="cell-sub">{name(cats.data, i.expense_category_id)}</div>
                        </td>
                        <td className="small">{rule ? rule.name : "—"}<div className="cell-sub">{rule ? allocationKind(rule.kind) : ""}{i.scope_kind && i.scope_kind !== "whole_site" ? ` · ${scopeKind(i.scope_kind)}` : ""}</div></td>
                        <td className="small">{type ? payerRule(type.payer_rule) : "—"}</td>
                        <td className="small">{frequency(i.frequency)}</td>
                        <td className="right"><Money value={i.period_amount} /></td>
                        <td className="right"><Money value={i.annual_amount} /></td>
                        {editable && (
                          <td className="right nowrap">
                            <button className="btn btn--ghost btn--sm btn--icon" type="button" aria-label={`${i.name} kalemini düzenle`} title={`${i.name} kalemini düzenle`} onClick={() => setEditing(i)}><Pencil aria-hidden="true" /></button>
                            <ConfirmButton
                              className="btn btn--ghost btn--sm btn--icon"
                              danger
                              title={`"${i.name}" kalemini kaldır`}
                              confirmLabel="Kaldır"
                              label={`${i.name} kalemini kaldır`}
                              body="Kalem taslak projeden çıkarılır."
                              onConfirm={() => del.mutateAsync(i.id)}
                            >
                              <Trash2 aria-hidden="true" /><span className="visually-hidden">Kaldır</span>
                            </ConfirmButton>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5}>Yıllık toplam</td>
                    <td className="right"><Money value={p.total_annual_amount} /></td>
                    {editable && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
        {canManage && (p.status === "draft" || p.status === "notified") && (
          <div className="card__foot row" style={{ gap: "var(--s-3)", alignItems: "flex-end" }}>
            {p.status === "draft" && (
              <>
                <div className="field">
                  <label className="field__label" htmlFor="notify-on">Tebliğ tarihi</label>
                  <input id="notify-on" className="field__input" type="date" max={todayIso()} value={notifyOn} onChange={(e) => setNotifyOn(e.target.value)} aria-describedby={notifyOn < todayIso() ? "notify-past" : undefined} />
                  {/* Geriye dönük tebliğ itiraz süresini kısaltır ya da bitmiş gösterir (C-10) */}
                  {notifyOn < todayIso() && <span className="field__hint" id="notify-past" style={{ color: "var(--warn-fg)" }}>Geçmiş tarih: itiraz süresi {formatDate(notifyOn)} tarihinden başlar; gerçek tebliğ günü bu değilse bugünü seçin.</span>}
                </div>
                <ConfirmButton
                  className="btn"
                  title="Tebliğ edildi olarak işaretle"
                  body={<>Proje malikleri {formatDate(notifyOn)} tarihinde bildirildi kabul edilir; itiraz süresi bu tarihten başlar. Bundan sonra kalemler değiştirilemez.{notifyOn < todayIso() && <> <strong>Tarih geçmişte</strong>: itiraz süresinin bir kısmı geçmiş sayılır.</>}</>}
                  disabled={p.items.length === 0}
                  onConfirm={() => notify.mutateAsync({ notified_on: notifyOn })}
                >
                  Tebliğ edildi
                </ConfirmButton>
              </>
            )}
            {p.status === "notified" && p.finalize_request_id && (
              <Alert tone="warn" title="Kesinleştirme onay bekliyor">
                "Bütçe" onay kuralına gönderildi; onaylanınca proje kesinleşir. <Link to={`/s/${site.slug}/onaylar/${p.finalize_request_id}`}>Onay talebini aç</Link>
              </Alert>
            )}
            {p.status === "notified" && !p.finalize_request_id && (
              <ConfirmButton
                className="btn btn--primary"
                title="Projeyi kesinleştir"
                body={'Kesinleşen proje geçerli proje olur; sonraki tahakkuklar bu kalemlerden hesaplanır. Önceki kesinleşmiş projenin yerini alır. "Bütçe" onay kuralı varsa önce onaya gider.'}
                onConfirm={() => finalize.mutateAsync({})}
              >
                Kesinleştir
              </ConfirmButton>
            )}
            {!p.finalize_request_id && <button className="btn btn--ghost ml-auto" type="button" onClick={() => { setEditing(null); setForm("reject"); }}><Ban aria-hidden="true" /> Reddet</button>}
          </div>
        )}
      </div>
      {p.items.length > 0 && <ItemShare items={p.items} total={p.total_annual_amount} />}
    </>
  );
}

/** Kalemlerin yıllık tutar payı: en büyük 5 kalem + kalanı "Diğer" (halkada 6 dilimden fazlası okunmaz) */
function ItemShare({ items, total }: { items: Item[]; total: string }) {
  const sorted = [...items].sort((a, b) => Number(b.annual_amount) - Number(a.annual_amount));
  const top = sorted.slice(0, 5).map((i) => ({ label: i.name, value: Number(i.annual_amount) }));
  const rest = sorted.slice(5).reduce((s, i) => s + Number(i.annual_amount), 0);
  const segments = rest > 0 ? [...top, { label: `Diğer (${sorted.length - 5} kalem)`, value: rest }] : top;
  const short = (v: number) => formatMoneyShort(v.toFixed(2));
  return (
    <div className="card">
      <div className="card__head">
        <span className="card__icon card__icon--warn"><PieChart aria-hidden="true" /></span>
        <span className="card__title">Kalem payları</span>
        <span className="card__meta ml-auto">yıllık</span>
      </div>
      <div className="card__body fin-share">
        <Donut label={`Kalemlere göre yıllık tutar, toplam ${formatMoneyShort(total)}`} centerSub="kalem" center={String(items.length)} format={short} segments={segments} />
      </div>
    </div>
  );
}

function ItemForm({ planId, item, cats, types, rules, onDone }: { planId: string; item: Item | null; cats: Category[]; types: ChargeType[]; rules: Rule[]; onDone: () => void }) {
  const [f, setF] = useState({
    name: item?.name ?? "",
    expense_category_id: item?.expense_category_id ?? cats[0]?.id ?? "",
    charge_type_id: item?.charge_type_id ?? types[0]?.id ?? "",
    allocation_rule_id: item?.allocation_rule_id ?? rules[0]?.id ?? "",
    annual_amount: item ? formatMoney(item.annual_amount, false) : "",
    frequency: item?.frequency ?? "monthly",
  });
  // Kalem yalnız bazı bloklara / tiplere dağıtılabilir (C-05, A-FN-05); backend kapsamı zaten destekliyor
  const [scope, setScope] = useState<Scope>({
    scope_kind: (item?.scope_kind as ScopeKind | undefined) ?? "whole_site",
    scope_block_ids: item?.scope_block_ids ?? [],
    scope_unit_type_ids: item?.scope_unit_type_ids ?? [],
    scope_usage: item?.scope_usage ?? null,
  });
  const [amountErr, setAmountErr] = useState<string>();
  const m = useSiteMutation<Record<string, unknown>, PlanDetail>(item ? "PUT" : "POST", item ? `/budget-plans/${planId}/items/${item.id}` : `/budget-plans/${planId}/items`, { onSuccess: onDone });
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = parseMoneyInput(f.annual_amount);
    if (!amount || Number(amount) <= 0) return setAmountErr("Geçerli bir yıllık tutar girin.");
    setAmountErr(undefined);
    m.mutate({
      name: f.name.trim(),
      expense_category_id: f.expense_category_id,
      charge_type_id: f.charge_type_id,
      allocation_rule_id: f.allocation_rule_id,
      annual_amount: amount,
      frequency: f.frequency,
      ...scope,
      sort_order: item?.sort_order ?? 0,
    });
  }

  return (
    <form className="card__body stack" style={{ gap: "var(--s-4)", borderBottom: "1px solid var(--line)", background: "var(--bg-inset)" }} onSubmit={submit} noValidate>
      <div className="strong">{item ? `"${item.name}" kalemini düzenle` : "Yeni kalem"}</div>
      <FormError error={m.error} />
      <div className="grid grid--kpi">
        <Field label="Kalem adı" required error={fieldError(m.error, "name")}>
          {(p) => <input {...p} className="field__input" value={f.name} onChange={up("name")} />}
        </Field>
        <Field label="Yıllık tutar (₺)" required error={amountErr ?? fieldError(m.error, "annual_amount")}>
          {(p) => <input {...p} className="field__input num" inputMode="decimal" value={f.annual_amount} onChange={up("annual_amount")} />}
        </Field>
        <Field label="Sıklık">
          {(p) => (
            <select {...p} className="field__input" value={f.frequency} onChange={up("frequency")}>
              {["monthly", "quarterly", "yearly", "one_time"].map((x) => <option key={x} value={x}>{frequency(x)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Gider kategorisi">
          {(p) => <select {...p} className="field__input" value={f.expense_category_id} onChange={up("expense_category_id")}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        </Field>
        <Field label="Tahakkuk tipi" hint="Ödeyeni belirler: aidat oturana, demirbaş malike.">
          {(p) => <select {...p} className="field__input" value={f.charge_type_id} onChange={up("charge_type_id")}>{types.map((t) => <option key={t.id} value={t.id}>{t.name} — {payerRule(t.payer_rule)}</option>)}</select>}
        </Field>
        <Field label="Dağıtım kuralı">
          {(p) => <select {...p} className="field__input" value={f.allocation_rule_id} onChange={up("allocation_rule_id")}>{rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
        </Field>
      </div>
      <ScopePicker idPrefix={`bi-${item?.id ?? "new"}`} value={scope} onChange={setScope} error={fieldError(m.error, "scope_block_ids") ?? fieldError(m.error, "scope_unit_type_ids") ?? fieldError(m.error, "scope_usage") ?? fieldError(m.error, "scope_kind")} />
      <div className="row" style={{ gap: "var(--s-2)" }}>
        <SubmitButton busy={m.isPending} disabled={!f.name.trim() || !f.annual_amount}>{item ? "Kaydet" : "Ekle"}</SubmitButton>
        <button className="btn btn--ghost" type="button" onClick={onDone}>Vazgeç</button>
      </div>
    </form>
  );
}
