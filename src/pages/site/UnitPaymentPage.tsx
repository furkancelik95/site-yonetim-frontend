import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import Decimal from "decimal.js";
import { CheckCircle2, ListChecks, Wallet } from "lucide-react";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { CashAccounts, Schemas } from "../../api/types";
import { Alert, Badge, Empty, ErrorState, Field, FormError, Loading, Money, PageHead, SubmitButton, fieldError } from "../../components/ui";
import { formatDate, formatMoney, parseMoneyInput, todayIso } from "../../lib/format";
import { accountKind, paymentMethod } from "../../lib/labels";
import { useSite } from "../../site/SiteContext";

type Preview = Schemas["UnitPaymentPreviewOut"];
type Result = Schemas["UnitPaymentResultOut"];

/**
 * Bölümden tek seferde tahsilat (C-21): malik ve oturan hesaplarının borcu aynı makbuz grubunda alınır.
 * Hangi hesaba ne kadar yazılacağını kullanıcı belirler; sistem sıra önermez (ürün kararı bekliyor).
 */
export function UnitPaymentPage() {
  const { unitId = "" } = useParams();
  const { site } = useSite();
  const base = `/s/${site.slug}`;
  const q = useSiteGet<Preview>(`/units/${unitId}/payment-preview`);
  const cash = useSiteGet<CashAccounts>("/cash-accounts");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [f, setF] = useState({ date: todayIso(), method: "bank_transfer", cash_account_id: "", reference: "", note: "" });
  const [done, setDone] = useState<Result | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const m = useSiteMutation<Record<string, unknown>, Result>("POST", `/units/${unitId}/payments`, {
    money: true,
    onSuccess: (r) => { setDone(r ?? null); setAmounts({}); setF((x) => ({ ...x, reference: "", note: "" })); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const u = q.data;
  const cashList = cash.data?.items.filter((c) => c.is_active) ?? [];
  const cashId = f.cash_account_id || (cashList.find((c) => (f.method === "cash" ? c.kind === "cash" : c.kind === "bank"))?.id ?? "");
  const total = Object.values(amounts).reduce((t, v) => { const n = parseMoneyInput(v); return n ? t.plus(n) : t; }, new Decimal(0));
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setAmount = (id: string, v: string) => { setAmounts((x) => ({ ...x, [id]: v })); setErrs((x) => ({ ...x, [id]: "" })); };
  // Backend hatayı kalem sırasıyla döner: items.0.amount → gönderilen ilk hesap
  const itemError = (id: string) => { const i = sent.indexOf(id); return i < 0 ? undefined : fieldError(m.error, `items.${i}.amount`) ?? fieldError(m.error, `items.${i}.ledger_account_id`) ?? fieldError(m.error, `items.${i}`); };

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    const items: { ledger_account_id: string; amount: string }[] = [];
    for (const { account: a } of u.accounts) {
      const raw = amounts[a.id]?.trim();
      if (!raw) continue;
      const amount = parseMoneyInput(raw);
      if (!amount || new Decimal(amount).lte(0)) next[a.id] = "Geçerli bir tutar girin (ör. 1.250,00).";
      else items.push({ ledger_account_id: a.id, amount });
    }
    setErrs(next);
    if (Object.values(next).some(Boolean) || items.length === 0) return;
    setDone(null);
    setSent(items.map((i) => i.ledger_account_id));
    m.mutate({ date: f.date, method: f.method, cash_account_id: cashId || null, reference: f.reference.trim() || null, note: f.note.trim() || null, items });
  }

  return (
    <div className="stack">
      <PageHead title={`${u.unit_name} · Tahsilat`} subtitle={<>Bölümün malik ve oturan hesaplarına tek seferde tahsilat. Toplam bakiye {formatMoney(u.total_balance)}.</>}
        actions={<Link className="btn" to={`${base}/daireler/${unitId}`}>Bölüme git</Link>} />
      {done && (
        <div className="card" role="status">
          <div className="card__head"><span className="card__icon card__icon--ok"><CheckCircle2 aria-hidden="true" /></span><span className="card__title">{formatMoney(done.total)} tahsil edildi</span></div>
          <div className="card__body card__body--flush"><div className="table-wrap"><table className="data">
            <caption className="visually-hidden">Kaydedilen tahsilatlar</caption>
            <thead><tr><th scope="col">Hesap</th><th scope="col" className="right">Borca sayılan</th><th scope="col" className="right">Avans kalan</th><th scope="col" className="right">Yeni bakiye</th><th scope="col"><span className="visually-hidden">Makbuz</span></th></tr></thead>
            <tbody>{done.parts.map((x) => (
              <tr key={x.payment.id}>
                <td>{accountKind(x.kind)} <span className="cell-sub mono">{x.reference_code}</span></td>
                <td className="right"><Money value={x.applied} /></td><td className="right"><Money value={x.unapplied} /></td><td className="right"><Money value={x.balance} tone="balance" /></td>
                <td className="right"><Link className="btn btn--sm" to={`${base}/makbuz/${x.payment.id}`}>Makbuz</Link></td>
              </tr>
            ))}</tbody>
          </table></div></div>
        </div>
      )}
      {u.accounts.length === 0 ? <div className="card"><Empty title="Açık cari hesap yok" icon={<Wallet aria-hidden="true" />}>Bölüme malik ya da oturan eklendiğinde cari hesabı açılır.</Empty></div> : (
        <form className="stack" onSubmit={submit} noValidate>
          <div className="grid grid--2">
            {u.accounts.map(({ account: a, open_total, open_debt_count, open_debts }) => (
              <div className="card" key={a.id}>
                <div className="card__head">
                  <span className="card__icon card__icon--accent"><Wallet aria-hidden="true" /></span>
                  <div><div className="card__title">{accountKind(a.kind)}{a.person_name && ` · ${a.person_name}`}</div><div className="card__meta"><Link className="mono" to={`${base}/cari/${a.id}`}>{a.reference_code}</Link> · bakiye {formatMoney(a.balance)}</div></div>
                </div>
                <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
                  {open_debts.length === 0 ? <p className="small muted mb-0">Açık borç yok. Yazılan tutar avans olarak kalır.</p> : (
                    <ul className="session-list">
                      {open_debts.map((d) => (
                        <li key={d.ledger_entry_id} className="row row--between small" style={{ gap: "var(--s-2)", flexWrap: "nowrap" }}>
                          <span>{d.description}{d.is_late_fee && <> <Badge tone="warn">Gecikme tazminatı</Badge></>}<span className="cell-sub" style={{ display: "block" }}>Vade {formatDate(d.due_date)}</span></span>
                          <Money value={d.open_amount} />
                        </li>
                      ))}
                      {open_debt_count > open_debts.length && <li className="small muted">ve {open_debt_count - open_debts.length} borç daha</li>}
                    </ul>
                  )}
                  <Field label={`${accountKind(a.kind)} hesabına (₺)`} hint={`Açık borç ${formatMoney(open_total)}`} error={errs[a.id] || itemError(a.id)}>
                    {(p) => <input {...p} className="field__input num" inputMode="decimal" autoComplete="off" value={amounts[a.id] ?? ""} onChange={(e) => setAmount(a.id, e.target.value)} />}
                  </Field>
                  {new Decimal(open_total).gt(0) && <div className="row"><button className="btn btn--sm" type="button" onClick={() => setAmount(a.id, formatMoney(open_total, false))}><ListChecks aria-hidden="true" /> Açık borcun tamamı</button></div>}
                </div>
              </div>
            ))}
          </div>
          <div className="card">
            <div className="card__head"><span className="card__title">Ödeme bilgisi</span></div>
            <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
              <FormError error={m.error} />
              <div className="grid grid--kpi">
                <Field label="Tarih" required error={fieldError(m.error, "date")}>{(p) => <input {...p} className="field__input" type="date" max={todayIso()} value={f.date} onChange={up("date")} />}</Field>
                <Field label="Yöntem" required error={fieldError(m.error, "method")}>{(p) => <select {...p} className="field__input" value={f.method} onChange={(e) => setF((x) => ({ ...x, method: e.target.value, cash_account_id: "" }))}>{["bank_transfer", "cash", "credit_card", "other"].map((k) => <option key={k} value={k}>{paymentMethod(k)}</option>)}</select>}</Field>
                <Field label="Kasa / banka hesabı" error={fieldError(m.error, "cash_account_id")}>{(p) => <select {...p} className="field__input" value={cashId} onChange={up("cash_account_id")}><option value="">Seçilmedi</option>{cashList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
                <Field label="Dekont / referans no" error={fieldError(m.error, "reference")}>{(p) => <input {...p} className="field__input" value={f.reference} onChange={up("reference")} />}</Field>
                <Field label="Not" error={fieldError(m.error, "note")}>{(p) => <input {...p} className="field__input" value={f.note} onChange={up("note")} />}</Field>
              </div>
              <Alert tone="info">Her hesapta tutar en eski borçtan başlayarak kapatılır; fazlası o hesapta avans kalır. Hesaplardan biri hatalıysa hiçbiri kaydedilmez.</Alert>
            </div>
            <div className="card__foot row row--between" style={{ gap: "var(--s-3)" }}>
              <span aria-live="polite">Toplam <strong className="num">{formatMoney(total.toFixed(2))}</strong></span>
              <SubmitButton busy={m.isPending} disabled={total.lte(0)}>Tahsilatı kaydet</SubmitButton>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
