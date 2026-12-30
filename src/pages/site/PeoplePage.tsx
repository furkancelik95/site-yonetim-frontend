import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { GitMerge, Pencil, UserPlus, Users, UserX } from "lucide-react";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { Page, Schemas } from "../../api/types";
import { CustomValuesCard } from "../../components/CustomValuesCard";
import { MaskedContact } from "../../components/MaskedContact";
import { ViewAsButton } from "../../components/ViewAs";
import { Alert, Avatar, ConfirmButton, Empty, ErrorState, Field, FormError, Kpi, Loading, PageHead, Pager, SubmitButton, fieldError } from "../../components/ui";
import { useDebounced, useUrlState } from "../../lib/hooks";
import { P, useSite } from "../../site/SiteContext";
import type { StructureSummary } from "./YapiPage";

type Person = Schemas["PersonOut"];
type DuplicateGroup = Schemas["DuplicateGroupOut"];

/** Kişiler (YAP-04): arama, düzenleme, mükerrer kayıt önerisi ve birleştirme. İletişim bilgisi maskeli. */
export function PeoplePage() {
  const { site, can } = useSite();
  const [s, set] = useUrlState({ q: "", page: "1" });
  const [search, setSearch] = useState(s.q);
  const q = useDebounced(search, 300);
  useEffect(() => { if (q !== s.q) set({ q, page: "1" }); }, [q]);
  const list = useSiteGet<Page<Person>>("/people", { q: s.q || undefined, page: s.page, page_size: 50 });
  // null: kapalı, "new": yeni kişi (A-KS-01), Person: düzenleme
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const manage = can(P.peopleManage);
  const viewAs = can(P.viewAsResident) && site.access_mode !== "view_as";
  const actions = manage || viewAs;
  // Özet göstergeler: süzgeçsiz kişi sayısı, mükerrer grup, maliksiz bölüm, bekleyen kayıt başvurusu
  const all = useSiteGet<Page<Person>>("/people", { page: 1, page_size: 1 });
  const dups = useSiteGet<DuplicateGroup[]>("/people/duplicates", undefined, { enabled: manage });
  const sum = useSiteGet<StructureSummary>("/structure/summary", undefined, { enabled: can(P.unitsManage) });
  const regs = useSiteGet<Page<unknown>>("/registrations", { status: "pending", page_size: 1 }, { enabled: manage });
  // Kartlar hepsi birden gelir: geç gelen özet sonradan eklenip diğerlerini kaydırmasın
  const settled = (on: boolean, x: { data?: unknown; isError: boolean }) => !on || x.data !== undefined || x.isError;
  const ready = !!all.data && settled(manage, dups) && settled(can(P.unitsManage), sum) && settled(manage, regs);
  return (
    <div className="stack">
      <PageHead title="Kişiler" subtitle="Malik, kiracı ve oturanlar. Telefon ve e-posta maskeli gösterilir; açmak denetim kaydına yazılır." actions={manage ? <button className="btn btn--primary" type="button" aria-expanded={editing === "new"} onClick={() => setEditing((v) => (v === "new" ? null : "new"))}><UserPlus aria-hidden="true" /> Kişi ekle</button> : undefined} />
      {!all.isError && (
        <div className={`grid grid--kpi${ready ? " rise" : ""}`}>
          {ready && all.data ? (
            <>
              <Kpi label="Kayıtlı kişi" icon={<Users aria-hidden="true" />} value={all.data.total} note="malik, kiracı ve oturan" />
              {manage && dups.data && <Kpi label="Mükerrer olabilir" icon={<GitMerge aria-hidden="true" />} tone={dups.data.length ? "warn" : "ok"} value={dups.data.length} note={dups.data.length ? "aynı telefon / e-posta grubu" : "çakışma yok"} />}
              {sum.data && <Kpi label="Maliksiz bölüm" icon={<UserX aria-hidden="true" />} tone={sum.data.units_without_owner.length ? "danger" : "ok"} value={sum.data.units_without_owner.length} note={`${sum.data.active_unit_count} etkin bölümden`} />}
              {manage && regs.data && <Kpi label="Bekleyen başvuru" icon={<UserPlus aria-hidden="true" />} tone={regs.data.total ? "warn" : undefined} value={regs.data.total} note={regs.data.total ? <Link to={`/s/${site.slug}/kayit-basvurulari`}>Sakin kaydına git</Link> : "kuyruk boş"} />}
            </>
          ) : (
            [0, 1, 2, 3].map((i) => <div key={i} className="skeleton skel__kpi" aria-hidden="true" />)
          )}
        </div>
      )}
      {manage && <Duplicates />}
      {editing && <PersonForm key={editing === "new" ? "new" : editing.id} p={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      <div className="card">
        <div className="card__head">
          <span className="card__icon card__icon--accent"><Users aria-hidden="true" /></span>
          <div>
            <div className="card__title">Kişi listesi</div>
            {list.data && <div className="card__meta">{list.data.total} kayıt</div>}
          </div>
          <div className="card__tools">
            <div className="field"><label className="field__label" htmlFor="p-q">Ara</label><input id="p-q" className="field__input" type="search" placeholder="Ad soyad" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          </div>
        </div>
        <div className="card__body card__body--flush">
          {list.isPending ? <Loading /> : list.isError ? <div className="card__body"><ErrorState error={list.error} onRetry={() => list.refetch()} /></div> : list.data.items.length === 0 ? <Empty title="Kişi bulunamadı" icon={<Users aria-hidden="true" />} /> : (
            <div className="table-wrap"><table className="data">
              <caption className="visually-hidden">Kişiler</caption>
              <thead><tr><th scope="col">Kişi</th><th scope="col">İletişim</th>{actions && <th scope="col"><span className="visually-hidden">İşlem</span></th>}</tr></thead>
              <tbody>{list.data.items.map((p) => (
                <tr key={p.id}>
                  <td><div className="cell-person"><Avatar name={p.full_name} size="sm" soft /><Link className="cell-main" to={p.id}>{p.full_name}</Link></div></td>
                  <td><MaskedContact personId={p.id} phone={p.phone} email={p.email} /></td>
                  {actions && <td className="right nowrap">{viewAs && <ViewAsButton personId={p.id} personName={p.full_name} />}{manage && <button className="btn btn--ghost btn--sm btn--icon" type="button" aria-label={`${p.full_name} düzenle`} title={`${p.full_name} düzenle`} onClick={() => setEditing(p)}><Pencil aria-hidden="true" /></button>}</td>}
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
        {list.data && list.data.total > list.data.page_size && <div className="card__foot"><Pager page={list.data.page} pageSize={list.data.page_size} total={list.data.total} onPage={(p) => set({ page: String(p) })} /></div>}
      </div>
    </div>
  );
}

function PersonForm({ p, onDone }: { p: Person | null; onDone: () => void }) {
  // Düzenlemede iletişim maskeli gelir; alan boş bırakılırsa değişmez, yalnız yazılan yeni değer gönderilir.
  const [f, setF] = useState({ first_name: p?.first_name ?? "", last_name: p?.last_name ?? "", phone: "", email: "" });
  const m = useSiteMutation<Record<string, unknown>, Person>(p ? "PATCH" : "POST", p ? `/people/${p.id}` : "/people", { onSuccess: onDone });
  function submit(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = { first_name: f.first_name.trim(), last_name: f.last_name.trim() };
    if (f.phone.trim()) body.phone = f.phone.trim();
    if (f.email.trim()) body.email = f.email.trim().toLocaleLowerCase("tr-TR");
    m.mutate(body);
  }
  return (
    <form className="card" onSubmit={submit} noValidate>
      <div className="card__head"><span className="card__title">{p ? `${p.full_name} — düzenle` : "Yeni kişi"}</span></div>
      <div className="card__body stack" style={{ gap: "var(--s-4)" }}>
        <FormError error={m.error} />
        <div className="grid grid--kpi">
          <Field label="Ad" required error={fieldError(m.error, "first_name")}>{(x) => <input {...x} className="field__input" value={f.first_name} onChange={(e) => setF((v) => ({ ...v, first_name: e.target.value }))} />}</Field>
          <Field label="Soyad" required error={fieldError(m.error, "last_name")}>{(x) => <input {...x} className="field__input" value={f.last_name} onChange={(e) => setF((v) => ({ ...v, last_name: e.target.value }))} />}</Field>
          <Field label="Telefon" hint={p?.phone ? `Kayıtlı: ${p.phone} — değiştirmek için yazın` : undefined} error={fieldError(m.error, "phone")}>{(x) => <input {...x} className="field__input" type="tel" inputMode="tel" placeholder="+90 5XX XXX XX XX" value={f.phone} onChange={(e) => setF((v) => ({ ...v, phone: e.target.value }))} />}</Field>
          <Field label="E-posta" hint={p?.email ? `Kayıtlı: ${p.email} — değiştirmek için yazın` : undefined} error={fieldError(m.error, "email")}>{(x) => <input {...x} className="field__input" type="email" inputMode="email" value={f.email} onChange={(e) => setF((v) => ({ ...v, email: e.target.value }))} />}</Field>
        </div>
        {p ? <CustomValuesCard entity="person" id={p.id} /> : <p className="small muted mb-0">Kişi bir bölüme bağlı olmadan oluşturulur. Malik, kiracı ya da oturan yapmak için bölüm kartında "Kişi ekle"den bu kişiyi seçin.</p>}
      </div>
      <div className="card__foot row" style={{ gap: "var(--s-2)" }}><SubmitButton busy={m.isPending} disabled={!f.first_name.trim() || !f.last_name.trim()}>{p ? "Kaydet" : "Kişiyi ekle"}</SubmitButton><button className="btn btn--ghost" type="button" onClick={onDone}>Vazgeç</button></div>
    </form>
  );
}

/** Aynı telefon ya da e-postayla iki kayıt: sistem önerir, otomatik birleştirme yok; yönetici onaylar, geri alınamaz. */
function Duplicates() {
  const q = useSiteGet<DuplicateGroup[]>("/people/duplicates");
  const merge = useSiteMutation<{ keep_id: string; merge_id: string }, unknown>("POST", "/people/merge");
  const [keep, setKeep] = useState<Record<string, string>>({});
  if (!q.data || q.data.length === 0) return null;
  return (
    <div className="card">
      <div className="card__head"><span className="card__icon card__icon--warn"><GitMerge aria-hidden="true" /></span><span className="card__title">Mükerrer olabilecek kayıtlar</span><span className="card__meta ml-auto">{q.data.length} grup</span></div>
      <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
        <Alert tone="info">Aynı {q.data.some((g) => g.kind === "phone") ? "telefon" : "e-posta"} ile birden çok kişi kaydı var. Birleştirince ilişkiler, geçmiş ve belgeler tek kişide toplanır; işlem geri alınamaz.</Alert>
        {q.data.map((g) => {
          const k = keep[g.key] ?? g.people[0]!.id;
          return (
            <div key={g.key} className="stack subcard" style={{ gap: "var(--s-2)" }}>
              <div className="small muted">Ortak {g.kind === "phone" ? "telefon" : "e-posta"}: <span className="mono">{g.key}</span></div>
              <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="visually-hidden">Hangi kayıt kalsın</legend>
                {g.people.map((p) => <label key={p.id} className="check" style={{ minHeight: 36 }}><input type="radio" name={`keep-${g.key}`} checked={k === p.id} onChange={() => setKeep((x) => ({ ...x, [g.key]: p.id }))} /><span>{p.full_name} <span className="muted">· {[p.phone, p.email].filter(Boolean).join(" · ")}</span>{k === p.id && <span className="muted"> (kalacak)</span>}</span></label>)}
              </fieldset>
              <div className="row" style={{ gap: "var(--s-2)" }}>
                {g.people.filter((p) => p.id !== k).map((p) => (
                  <ConfirmButton key={p.id} className="btn btn--sm" danger title={`${p.full_name} kaydını birleştir`} confirmLabel="Birleştir (geri alınamaz)" body={`${p.full_name} kaydındaki tüm ilişkiler ve geçmiş, seçili kayda taşınır; bu kayıt kaldırılır.`} onConfirm={() => merge.mutateAsync({ keep_id: k, merge_id: p.id })}>
                    <GitMerge aria-hidden="true" /> {p.full_name} kaydını birleştir
                  </ConfirmButton>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
