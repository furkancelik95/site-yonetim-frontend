import { useState } from "react";
import { Link } from "react-router";
import { BarChart3, Clock, FileText, Inbox, PieChart, Plus, Repeat, Tag } from "lucide-react";
import { BarChart, Donut } from "../../components/charts";
import { openDocument } from "../../api/client";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { CashAccounts, Page, Schemas } from "../../api/types";
import { ExcelButton } from "../../components/ExcelButton";
import { useToast } from "../../components/toast";
import { Badge, ConfirmButton, Empty, ErrorState, IconChip, Kpi, Loading, Money, PageHead, Pager } from "../../components/ui";
import { formatDate, formatMoney, formatMoneyShort, todayIso } from "../../lib/format";
import { useUrlState } from "../../lib/hooks";
import { P, useSite } from "../../site/SiteContext";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

type Expenses = Schemas["ExpensePage"];
type Expense = Schemas["ExpenseOut"];
type Category = Schemas["ExpenseCategoryOut"];

export function ExpensesPage() {
  const { site, can } = useSite();
  const year = String(new Date().getFullYear());
  const [s, set] = useUrlState({ year, month: "", from: "", to: "", vendor: "", contract: "", category: "", paid: "", page: "1" });
  // Tarih aralığı yazılınca yıl/ay süzgeci devreden çıkar (ikisi birden sorgulanırsa kesişim boş kalabilir)
  const range = !!(s.from || s.to);
  const filters = {
    ...(range ? { date_from: s.from || undefined, date_to: s.to || undefined } : { year: s.year, month: s.month || undefined }),
    category_id: s.category, paid: s.paid, vendor_id: s.vendor || undefined, contract_id: s.contract || undefined,
  };
  const vendors = useSiteGet<Page<Schemas["VendorOut"]>>("/vendors", { page_size: 200 });
  const contracts = useSiteGet<Schemas["ContractOut"][]>("/contracts");
  const periodLabel = range ? `${s.from ? formatDate(s.from) : "başlangıç"} – ${s.to ? formatDate(s.to) : "bugün"}` : s.month ? `${MONTHS[Number(s.month) - 1]} ${s.year}` : s.year;
  const filtered = range || !!(s.month || s.vendor || s.contract || s.category || s.paid);
  const r = useSiteGet<Expenses>("/expenses", { ...filters, page: s.page, page_size: 50 });
  const cats = useSiteGet<Category[]>("/expense-categories");
  const catName = (id: string) => cats.data?.find((c) => c.id === id)?.name ?? "—";
  const sum = r.data?.summary;
  const years = Array.from({ length: 4 }, (_, i) => String(Number(year) - i));

  return (
    <div className="stack">
      <PageHead
        title="Gider defteri"
        subtitle="Kayıt silinmez; hatalı gider eksi tutarlı düzeltme kaydıyla geri alınır."
        actions={
          <>
            <ExcelButton path={`/sites/${site.slug}/expenses/export.xlsx`} query={filters} fileName={`giderler-${range ? [s.from, s.to].filter(Boolean).join("_") : s.month ? `${s.year}-${s.month.padStart(2, "0")}` : s.year}.xlsx`} />
            <Link className="btn" to="tekrarlanan"><Repeat aria-hidden="true" /> Tekrarlanan</Link>
            {can(P.expensesManage) && <Link className="btn btn--primary" to="yeni"><Plus aria-hidden="true" /> Gider ekle</Link>}
          </>
        }
      />

      {sum ? (
        <div className="grid grid--kpi rise">
          <Kpi label={`${periodLabel} toplam gider`} tone="accent" icon={<Inbox aria-hidden="true" />} value={formatMoneyShort(sum.total)} note={formatMoney(sum.total)} />
          <Kpi label="Ödenmemiş" tone={sum.unpaid_count > 0 ? "warn" : "ok"} icon={<Clock aria-hidden="true" />} value={formatMoneyShort(sum.unpaid_total)} note={`${sum.unpaid_count} gider`} />
          {sum.by_category.slice(0, 2).map((c) => (
            <Kpi key={c.category_id} label={c.name} icon={<Tag aria-hidden="true" />} value={formatMoneyShort(c.total)} note={`${c.count} kayıt`} />
          ))}
        </div>
      ) : r.isPending ? (
        <div className="grid grid--kpi">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton skel__kpi" />)}</div>
      ) : null}

      {/* Grafikler süzgeçten bağımsız: yılın tamamını gösterir (kategori/durum süzgeci yalnız tabloyu daraltır) */}
      <ExpenseCharts year={s.year} byCategory={!s.category && !s.paid ? sum?.by_category : undefined} onMonth={(m) => set({ month: String(m), from: "", to: "", page: "1" })} />

      <div className="card">
        <div className="card__head">
          <span className="card__icon card__icon--accent"><Inbox aria-hidden="true" /></span>
          <div>
            <div className="card__title">Giderler</div>
            {r.data && <div className="card__meta">{r.data.total} kayıt</div>}
          </div>
          <div className="card__tools">
            <div className="field">
              <label className="field__label" htmlFor="e-year">Yıl</label>
              <select id="e-year" className="field__input" value={s.year} disabled={range} onChange={(e) => set({ year: e.target.value, page: "1" })}>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="e-month">Ay</label>
              <select id="e-month" className="field__input" value={s.month} disabled={range} onChange={(e) => set({ month: e.target.value, page: "1" })}>
                <option value="">Tümü</option>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div className="field"><label className="field__label" htmlFor="e-from">Başlangıç</label><input id="e-from" className="field__input" type="date" max={s.to || undefined} value={s.from} onChange={(e) => set({ from: e.target.value, page: "1" })} /></div>
            <div className="field"><label className="field__label" htmlFor="e-to">Bitiş</label><input id="e-to" className="field__input" type="date" min={s.from || undefined} value={s.to} onChange={(e) => set({ to: e.target.value, page: "1" })} /></div>
            {vendors.data && vendors.data.items.length > 0 && (
              <div className="field">
                <label className="field__label" htmlFor="e-vendor">Tedarikçi</label>
                <select id="e-vendor" className="field__input" style={{ maxWidth: "18rem" }} value={s.vendor} onChange={(e) => set({ vendor: e.target.value, page: "1" })}>
                  <option value="">Tümü</option>
                  {vendors.data.items.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
            )}
            {contracts.data && contracts.data.length > 0 && (
              <div className="field">
                <label className="field__label" htmlFor="e-contract">Sözleşme</label>
                <select id="e-contract" className="field__input" style={{ maxWidth: "18rem" }} value={s.contract} onChange={(e) => set({ contract: e.target.value, page: "1" })}>
                  <option value="">Tümü</option>
                  {contracts.data.map((c) => <option key={c.id} value={c.id}>{c.vendor} — {c.subject}</option>)}
                </select>
              </div>
            )}
            <div className="field">
              <label className="field__label" htmlFor="e-cat">Kategori</label>
              <select id="e-cat" className="field__input" value={s.category} onChange={(e) => set({ category: e.target.value, page: "1" })}>
                <option value="">Tümü</option>
                {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="e-paid">Durum</label>
              <select id="e-paid" className="field__input" value={s.paid} onChange={(e) => set({ paid: e.target.value, page: "1" })}>
                <option value="">Tümü</option>
                <option value="true">Ödendi</option>
                <option value="false">Ödenmedi</option>
              </select>
            </div>
            {filtered && <button className="btn btn--ghost" type="button" onClick={() => set({ month: "", from: "", to: "", vendor: "", contract: "", category: "", paid: "", page: "1" })}>Süzgeci temizle</button>}
          </div>
        </div>
        <div className="card__body card__body--flush">
          {r.isPending ? (
            <Loading />
          ) : r.isError ? (
            <div className="card__body"><ErrorState error={r.error} onRetry={() => r.refetch()} /></div>
          ) : r.data.items.length === 0 ? (
            <Empty title="Bu filtreye uyan gider yok" icon={<Inbox aria-hidden="true" />}>{can(P.expensesManage) ? "Yeni gider ekleyebilir ya da filtreyi değiştirebilirsiniz." : "Filtreyi değiştirin."}</Empty>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <caption className="visually-hidden">Giderler</caption>
                <thead>
                  <tr>
                    <th scope="col">Tarih</th>
                    <th scope="col">Gider</th>
                    <th scope="col">Kategori</th>
                    <th scope="col">Durum</th>
                    <th scope="col" className="right">Tutar</th>
                    <th scope="col"><span className="visually-hidden">İşlem</span></th>
                  </tr>
                </thead>
                <tbody>
                  {r.data.items.map((e) => (
                    <ExpenseRow key={e.id} e={e} cat={catName(e.expense_category_id)} canManage={can(P.expensesManage)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {r.data && (
          <div className="card__foot">
            <Pager page={r.data.page} pageSize={r.data.page_size} total={r.data.total} onPage={(p) => set({ page: String(p) })} />
          </div>
        )}
      </div>
    </div>
  );
}

const short = (v: number) => formatMoneyShort(v.toFixed(2));
const monthShort = (m: number) => new Date(2000, m - 1, 1).toLocaleDateString("tr-TR", { month: "short" });

/**
 * Aylık gider çubukları (gelir-gider raporundan, rapor izni varsa) ve kategori halkası
 * (gider listesinin özetinden). Rapor yoksa yalnız halka; ikisi de yoksa hiçbir şey.
 */
function ExpenseCharts({ year, byCategory, onMonth }: { year: string; byCategory?: Schemas["ExpensePage"]["summary"]["by_category"]; onMonth: (m: number) => void }) {
  const { can } = useSite();
  const rep = useSiteGet<Schemas["IncomeExpenseOut"]>("/reports/income-expense", { year }, { enabled: can(P.reportsRead) });
  const months = rep.data?.months.filter((m) => Number(m.expense) !== 0 || Number(m.income) !== 0) ?? [];
  const nowMonth = new Date().getFullYear() === Number(year) ? new Date().getMonth() + 1 : -1;
  const hi = months.findIndex((m) => m.month === nowMonth);
  const bar = months.length > 0 && (
    <div className="card">
      <div className="card__head">
        <span className="card__icon card__icon--accent"><BarChart3 aria-hidden="true" /></span>
        <span className="card__title">Aylık gider</span>
        <span className="card__meta ml-auto">{year} · gelir-gider raporundan</span>
      </div>
      <div className="card__body fin-chart">
        <BarChart label={`${year} aylık gider`} data={months.map((m) => ({ label: monthShort(m.month), value: Number(m.expense) }))} format={short} highlight={hi >= 0 ? hi : undefined} />
      </div>
    </div>
  );
  const pie = byCategory && byCategory.length > 0 && (
    <div className="card">
      <div className="card__head">
        <span className="card__icon card__icon--warn"><PieChart aria-hidden="true" /></span>
        <span className="card__title">Kategoriye göre</span>
      </div>
      <div className="card__body fin-pie">
        <Donut
          label="Kategoriye göre gider"
          centerSub="kategori"
          center={String(byCategory.length)}
          format={short}
          segments={byCategory.map((c) => ({ label: c.name, value: Number(c.total) }))}
        />
      </div>
    </div>
  );
  if (!bar && !pie) return null;
  const byMonth = rep.data && rep.data.categories.length > 0 && <CategoryMonths r={rep.data} onMonth={onMonth} />;
  if (bar && pie) return <><div className="grid grid--main">{bar}{pie}</div>{byMonth}</>;
  return <>{bar || pie}{byMonth}</>;
}

/** Kategori × ay kırılımı (A-BG-02): tutarlar rapordan gelir, burada hesap yapılmaz. Ay başlığı listeyi o aya süzer. */
function CategoryMonths({ r, onMonth }: { r: Schemas["IncomeExpenseOut"]; onMonth: (m: number) => void }) {
  const months = r.months.filter((m) => (m.categories ?? []).length > 0);
  if (months.length === 0) return null;
  return (
    <details className="card">
      <summary className="card__head" style={{ cursor: "pointer" }}>
        <span className="card__icon card__icon--accent"><Tag aria-hidden="true" /></span>
        <span className="card__title">Aylık kategori kırılımı</span>
        <span className="card__meta ml-auto">{r.year} · {months.length} ay</span>
      </summary>
      <div className="card__body card__body--flush"><div className="table-wrap"><table className="data">
        <caption className="visually-hidden">{r.year} giderleri, kategori ve aya göre</caption>
        <thead><tr><th scope="col">Kategori</th>{months.map((m) => <th key={m.month} scope="col" className="right"><button className="linkish" type="button" aria-label={`${MONTHS[m.month - 1]} giderlerini listele`} onClick={() => onMonth(m.month)}>{monthShort(m.month)}</button></th>)}<th scope="col" className="right">Yıl</th></tr></thead>
        <tbody>{r.categories.map((c) => (
          <tr key={c.category_id}>
            <td className="cell-main">{c.name}</td>
            {months.map((m) => { const x = m.categories?.find((k) => k.category_id === c.category_id); return <td key={m.month} className="right nowrap">{x ? <Money value={x.amount} /> : <span className="muted">—</span>}</td>; })}
            <td className="right nowrap strong"><Money value={c.amount} /></td>
          </tr>
        ))}</tbody>
        <tfoot><tr><td>Toplam</td>{months.map((m) => <td key={m.month} className="right nowrap"><Money value={m.expense} /></td>)}<td className="right nowrap"><Money value={r.total_expense} /></td></tr></tfoot>
      </table></div></div>
    </details>
  );
}

function ExpenseRow({ e, cat, canManage }: { e: Expense; cat: string; canManage: boolean }) {
  const { site } = useSite();
  const toast = useToast();
  const muted = e.is_reversed || e.is_reversal;
  return (
    <tr style={muted ? { opacity: 0.7 } : undefined}>
      <td className="small nowrap">{formatDate(e.date)}</td>
      <td>
        <div className="cell-person">
          <IconChip tone={e.is_reversal || e.is_reversed ? "muted" : e.is_paid ? "ok" : "warn"}><Inbox aria-hidden="true" /></IconChip>
          <div>
            <div className="cell-main">{e.description}</div>
            <div className="cell-sub">{[e.vendor, e.document_number].filter(Boolean).join(" · ") || "—"}{e.contract_id && <> · <Link to={`/s/${site.slug}/sozlesmeler/${e.contract_id}`}>Sözleşme</Link></>}</div>
          </div>
        </div>
      </td>
      <td className="small"><span className="badge badge--muted"><Tag aria-hidden="true" /> {cat}</span></td>
      <td>
        {e.is_reversal ? <Badge tone="muted">Düzeltme kaydı</Badge> : e.is_reversed ? <Badge tone="danger">Geri alındı</Badge> : e.is_paid ? <Badge tone="ok">Ödendi {formatDate(e.paid_on)}</Badge> : <Badge tone="warn">Ödenmedi</Badge>}
      </td>
      <td className="right"><Money value={e.amount} /></td>
      <td className="right nowrap">
        {e.stored_file_id && (
          <button
            className="btn btn--ghost btn--sm"
            type="button"
            onClick={() => openDocument(`/sites/${site.slug}/files/${e.stored_file_id}`).catch(() => toast("Belge açılamadı.", "danger"))}
          >
            <FileText aria-hidden="true" /> Belge
          </button>
        )}
        {canManage && !e.is_paid && !muted && <PayButton e={e} />}
        {canManage && !muted && <ReverseExpenseButton e={e} />}
      </td>
    </tr>
  );
}

function PayButton({ e }: { e: Expense }) {
  const cash = useSiteGet<CashAccounts>("/cash-accounts");
  const accounts = cash.data?.items.filter((c) => c.is_active) ?? [];
  const [acc, setAcc] = useState("");
  const [date, setDate] = useState(todayIso());
  const m = useSiteMutation<{ cash_account_id: string; paid_on: string }, Expense>("POST", `/expenses/${e.id}/pay`, { money: true });
  const chosen = acc || accounts[0]?.id || "";
  return (
    <ConfirmButton
      className="btn btn--sm"
      title={`"${e.description}" — ödendi olarak işaretle`}
      confirmLabel="Ödendi"
      body={
        <div className="stack" style={{ gap: "var(--s-3)" }}>
          <p className="mb-0">{formatMoney(e.amount)} seçilen hesaptan çıkış olarak kaydedilir.</p>
          <div className="field">
            <label className="field__label" htmlFor={`pay-acc-${e.id}`}>Ödendiği hesap</label>
            <select id={`pay-acc-${e.id}`} className="field__input" value={chosen} onChange={(x) => setAcc(x.target.value)}>
              {accounts.map((c) => <option key={c.id} value={c.id}>{c.name} — {formatMoney(c.balance)}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`pay-date-${e.id}`}>Ödeme tarihi</label>
            <input id={`pay-date-${e.id}`} className="field__input" type="date" value={date} onChange={(x) => setDate(x.target.value)} />
          </div>
        </div>
      }
      onConfirm={() => m.mutateAsync({ cash_account_id: chosen, paid_on: date })}
    >
      Öde
    </ConfirmButton>
  );
}

function ReverseExpenseButton({ e }: { e: Expense }) {
  const [reason, setReason] = useState("");
  const m = useSiteMutation<{ reason: string }, Expense>("POST", `/expenses/${e.id}/reverse`, { money: true });
  return (
    <ConfirmButton
      className="btn btn--ghost btn--sm"
      danger
      title={`"${e.description}" giderini geri al`}
      confirmLabel="Geri al"
      body={
        <div className="stack" style={{ gap: "var(--s-3)" }}>
          <p className="mb-0">Eksi tutarlı bir düzeltme kaydı oluşur; orijinal kayıt yerinde kalır.{e.is_paid ? " Ödeme de kasaya geri girer." : ""}</p>
          <div className="field">
            <label className="field__label" htmlFor={`rev-e-${e.id}`}>Gerekçe *</label>
            <input id={`rev-e-${e.id}`} className="field__input" value={reason} onChange={(x) => setReason(x.target.value)} />
          </div>
        </div>
      }
      onConfirm={() => {
        if (!reason.trim()) throw new Error("Gerekçe zorunlu.");
        return m.mutateAsync({ reason: reason.trim() });
      }}
    >
      Geri al
    </ConfirmButton>
  );
}
