import { memo, useCallback, useEffect, useMemo, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClipboardPaste, Pencil, Plus, Rows3, Trash2, Undo2 } from "lucide-react";
import { api, get } from "../../api/client";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { Page, Schemas } from "../../api/types";
import { Alert, Badge, ConfirmButton, FormError, Kpi, PageHead } from "../../components/ui";
import { formatDecimal } from "../../lib/format";
import { unitUsage } from "../../lib/labels";
import { useSite } from "../../site/SiteContext";

type Key = keyof Schemas["UnitTableRowIn"];
type Row = { id: number; cells: Partial<Record<Key, string>> };
type Preview = Schemas["UnitTablePreviewOut"];
type Result = Schemas["UnitTableResultOut"];
type Unit = Schemas["UnitListItem"];
type Issue = Schemas["ImportIssueOut"];

const MAX_ROWS = 500; // backend sınırı
const USAGES = ["residential", "commercial", "storage", "parking"];

/** `label`: backend'in sorunlarda döndüğü sütun adı; hücreyi işaretlemek için birebir aynı olmalı. */
const COLS: { key: Key; label: string; group: string; width: number; numeric?: boolean; required?: boolean }[] = [
  { key: "block", label: "Blok", group: "Bölüm", width: 90 },
  { key: "number", label: "Daire No", group: "Bölüm", width: 90, required: true },
  { key: "floor", label: "Kat", group: "Bölüm", width: 70, numeric: true },
  { key: "unit_type", label: "Daire Tipi", group: "Bölüm", width: 110 },
  { key: "gross_area", label: "Brüt m²", group: "Bölüm", width: 100, numeric: true },
  { key: "net_area", label: "Net m²", group: "Bölüm", width: 100, numeric: true },
  { key: "land_share_numerator", label: "Arsa Payı Pay", group: "Bölüm", width: 110, numeric: true },
  { key: "land_share_denominator", label: "Arsa Payı Payda", group: "Bölüm", width: 120, numeric: true },
  { key: "usage", label: "Kullanım", group: "Bölüm", width: 120 },
  { key: "owner_first_name", label: "Malik Ad", group: "Malik", width: 140, required: true },
  { key: "owner_last_name", label: "Malik Soyad", group: "Malik", width: 140, required: true },
  { key: "owner_phone", label: "Malik Telefon", group: "Malik", width: 150 },
  { key: "owner_email", label: "Malik E-posta", group: "Malik", width: 190 },
  { key: "tenant_first_name", label: "Kiracı Ad", group: "Kiracı", width: 140 },
  { key: "tenant_last_name", label: "Kiracı Soyad", group: "Kiracı", width: 140 },
  { key: "tenant_phone", label: "Kiracı Telefon", group: "Kiracı", width: 150 },
  { key: "tenant_email", label: "Kiracı E-posta", group: "Kiracı", width: 190 },
];
const GROUPS = ["Bölüm", "Malik", "Kiracı"].map((g) => [g, COLS.filter((c) => c.group === g).length] as const);

let seq = 0;
const blank = (n: number): Row[] => Array.from({ length: n }, () => ({ id: ++seq, cells: {} }));
const isEmpty = (r: Row) => Object.values(r.cells).every((v) => !v?.trim());

/** "Ayşe Nur Yılmaz" → ad: "Ayşe Nur", soyad: "Yılmaz" */
function splitName(full: string | undefined) {
  const parts = (full ?? "").trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop()! : "";
  return [parts.join(" "), last] as const;
}

function fromUnit(u: Unit): Row {
  const [of, ol] = splitName(u.owner_names[0]);
  const [tf, tl] = splitName(u.tenant_names[0]);
  const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
  return {
    id: ++seq,
    cells: {
      block: u.block.name, number: u.number, floor: s(u.floor), unit_type: u.unit_type?.name ?? "",
      gross_area: s(u.gross_area).replace(".", ","), net_area: s(u.net_area).replace(".", ","),
      land_share_numerator: s(u.land_share_numerator), land_share_denominator: s(u.land_share_denominator), usage: unitUsage(u.usage),
      owner_first_name: of, owner_last_name: ol, tenant_first_name: tf, tenant_last_name: tl,
    },
  };
}

/** Panodaki sekme ayrımlı metin (Excel, Google E-Tablolar) → hücreler */
function parseClipboard(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
  return lines.map((l) => l.split("\t").map((c) => c.trim()));
}

/** Tablo modu (C-19): bölümleri Excel'e çıkmadan toplu ekleme ve güncelleme. Doğrulama ve yazma kuralı sunucudadır. */
export function UnitTablePage() {
  const { site } = useSite();
  const base = `/s/${site.slug}`;
  const [rows, setRows] = useState<Row[]>(() => blank(5));
  const [update, setUpdate] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [block, setBlock] = useState("");
  const blocks = useSiteGet<Page<Schemas["BlockOut"]>>("/blocks", { page_size: 200 });

  const filled = useMemo(() => rows.filter((r) => !isEmpty(r)), [rows]);
  const body = () => ({ rows: filled.map((r) => r.cells), update_existing: update });
  const preview = useMutation({ mutationFn: () => api<Preview>("POST", `/sites/${site.slug}/units/table/preview`, { body: body() }) });
  // Önizleme hangi satırlarla yapıldıysa sonuç onlara aittir; satır değişince önizleme geçersiz sayılır
  const [checked, setChecked] = useState<number[]>([]);
  const save = useSiteMutation<unknown, Result>("POST", "/units/table", {
    onSuccess: (r) => {
      setResult(r);
      preview.reset();
      // Kaydedilen satırlar tablodan çıkar, hatalı satırlar düzeltilmek üzere kalır
      const failed = new Set(r.rows.filter((x) => x.action === "error").map((x) => checked[x.row_number - 1]));
      setRows((x) => { const left = x.filter((row) => failed.has(row.id)); return left.length ? left : blank(5); });
      setChecked([]);
    },
  });
  const load = useMutation({
    mutationFn: async () => {
      const out: Unit[] = [];
      for (let page = 1; ; page++) {
        const r = await get<Page<Unit>>(`/sites/${site.slug}/units`, { block_id: block || undefined, page, page_size: 200 });
        out.push(...r.items.filter((u) => u.is_active));
        if (out.length >= MAX_ROWS || page * r.page_size >= r.total) return { units: out.slice(0, MAX_ROWS), cut: r.total > MAX_ROWS };
      }
    },
    onSuccess: ({ units, cut }) => {
      changed();
      setRows((x) => [...x.filter((r) => !isEmpty(r)), ...units.map(fromUnit)].slice(0, MAX_ROWS));
      setNote(cut ? `Bir seferde en fazla ${MAX_ROWS} satır düzenlenir; ilk ${MAX_ROWS} bölüm getirildi. Blok seçerek bölebilirsiniz.` : `${units.length} kayıtlı bölüm tabloya getirildi.`);
    },
  });

  const resetPreview = preview.reset;
  const changed = useCallback(() => { resetPreview(); setNote(null); }, [resetPreview]);

  // Yarım kalan tablo sekme kapanınca kaybolmasın
  const dirty = filled.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setCell = useCallback((id: number, key: Key, value: string) => {
    changed();
    setRows((x) => x.map((r) => (r.id === id ? { ...r, cells: { ...r.cells, [key]: value } } : r)));
  }, [changed]);
  const removeRow = useCallback((id: number) => {
    changed();
    setRows((x) => { const left = x.filter((r) => r.id !== id); return left.length ? left : blank(1); });
  }, [changed]);
  const paste = useCallback((id: number, col: number, text: string) => {
    let data = parseClipboard(text);
    // Şablonun başlık satırı da kopyalandıysa atlanır
    const head = data[0]?.[0]?.toLocaleLowerCase("tr-TR");
    if (data.length > 1 && head && COLS[col] && head === COLS[col].label.toLocaleLowerCase("tr-TR")) data = data.slice(1);
    changed();
    setRows((x) => {
      const start = x.findIndex((r) => r.id === id);
      const next = [...x];
      const room = MAX_ROWS - start;
      if (data.length > room) setNote(`Tablo en fazla ${MAX_ROWS} satır alır; ${data.length - room} satır yapıştırılmadı.`);
      data.slice(0, room).forEach((line, i) => {
        const at = start + i;
        const row = next[at] ?? blank(1)[0]!;
        const cells = { ...row.cells };
        line.forEach((v, j) => { const c = COLS[col + j]; if (c) cells[c.key] = v; });
        next[at] = { ...row, cells };
      });
      return next;
    });
  }, [changed]);

  const p = preview.data;
  const issuesOf = useMemo(() => {
    const map = new Map<number, Issue[]>();
    for (const i of (p?.issues ?? [])) {
      const id = i.row_number ? checked[i.row_number - 1] : undefined;
      if (id !== undefined) map.set(id, [...(map.get(id) ?? []), i]);
    }
    return map;
  }, [p, checked]);
  const actionOf = useMemo(() => new Map((p?.rows ?? []).map((r) => [checked[r.row_number - 1], r])), [p, checked]);
  const writable = p ? p.new_count + (p.update_count ?? 0) : 0;

  return (
    <div className="stack">
      <PageHead title="Tablo modu" subtitle="Birden çok bağımsız bölümü tek ekranda ekleyin ya da güncelleyin. Excel'den kopyaladığınız hücreleri doğrudan yapıştırabilirsiniz."
        actions={<><Link className="btn" to={`${base}/daireler`}>Daireler</Link><Link className="btn" to={`${base}/iceri-aktar`}>Excel'den aktar</Link></>} />

      {result && (
        <Alert tone={result.error_count ? "warn" : "ok"} title={result.error_count ? "Kaydedildi, düzeltilecek satırlar var" : "Kaydedildi"}>
          {result.created_units} bölüm eklendi, {result.updated_units ?? 0} bölüm güncellendi{result.created_people > 0 && `, ${result.created_people} kişi oluşturuldu`}.
          {result.error_count > 0 && ` ${result.error_count} hatalı satır tabloda duruyor; düzeltip yeniden kaydedin.`}
          {(result.conflicts?.length ?? 0) > 0 && <> Malik ya da kiracısı farklı olduğu için kişisi değiştirilmeyenler: {result.conflicts!.join(", ")}.</>}
          {result.import_id && <> <Link to={`${base}/iceri-aktar`}><Undo2 aria-hidden="true" style={{ width: 14, height: 14 }} /> 7 gün içinde içeri aktarım geçmişinden geri alabilirsiniz.</Link></>}
        </Alert>
      )}

      <div className="card">
        <div className="card__head">
          <span className="card__icon card__icon--accent"><Rows3 aria-hidden="true" /></span>
          <div>
            <div className="card__title">Bölüm tablosu</div>
            <div className="card__meta">{filled.length} dolu satır · en fazla {MAX_ROWS}</div>
          </div>
          <div className="card__tools">
            <div className="field"><label className="field__label" htmlFor="ut-block">Kayıtlı bölümler</label>
              <select id="ut-block" className="field__input" value={block} onChange={(e) => setBlock(e.target.value)}>
                <option value="">Tüm bloklar</option>{blocks.data?.items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <button className="btn" type="button" style={{ alignSelf: "flex-end" }} disabled={load.isPending} aria-busy={load.isPending || undefined} onClick={() => load.mutate()}><Pencil aria-hidden="true" /> Tabloya getir</button>
          </div>
        </div>
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          <p className="small muted mb-0 row" style={{ gap: "var(--s-2)", flexWrap: "nowrap", alignItems: "flex-start" }}><ClipboardPaste aria-hidden="true" style={{ width: 18, height: 18, flex: "0 0 18px" }} /><span>İlk hücreye tıklayıp yapıştırın; satırlar kendiliğinden eklenir. Enter bir alt satıra geçer. Boş bıraktığınız hücre kayıtlı bilgiyi silmez.</span></p>
          <label className="check"><input type="checkbox" checked={update} onChange={(e) => { setUpdate(e.target.checked); preview.reset(); }} /><span>Kayıtlı bölümleri güncelle <span className="muted">(kapalıysa atlanır)</span></span></label>
          {note && <Alert tone="info">{note}</Alert>}
          <FormError error={load.error ?? preview.error ?? save.error} />
        </div>
        <div className="card__body--flush">
          <div className="table-wrap sheet-grid">
            <table className="data">
              <caption className="visually-hidden">Toplu bölüm girişi; her satır bir bağımsız bölüm</caption>
              <thead>
                <tr><th rowSpan={2} scope="col" className="sheet-grid__no">Satır</th>{GROUPS.map(([g, n]) => <th key={g} scope="colgroup" colSpan={n}>{g}</th>)}<th rowSpan={2} scope="col"><span className="visually-hidden">Satırı sil</span></th></tr>
                <tr>{COLS.map((c) => <th key={c.key} scope="col" style={{ minWidth: c.width }}>{c.label.replace(/^(Malik|Kiracı) /, "").toLocaleUpperCase("tr-TR")}{c.required && <span className="field__error" aria-hidden="true"> *</span>}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, i) => <TableRow key={r.id} row={r} index={i} issues={issuesOf.get(r.id)} plan={actionOf.get(r.id)} onCell={setCell} onPaste={paste} onRemove={removeRow} />)}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card__foot row row--between" style={{ gap: "var(--s-2)" }}>
          <button className="btn btn--ghost" type="button" disabled={rows.length >= MAX_ROWS} onClick={() => setRows((x) => [...x, ...blank(Math.min(5, MAX_ROWS - x.length))])}><Plus aria-hidden="true" /> 5 satır ekle</button>
          <div className="row" style={{ gap: "var(--s-2)" }}>
            <button className={p ? "btn" : "btn btn--primary"} type="button" disabled={!dirty || preview.isPending} aria-busy={preview.isPending || undefined} onClick={() => { setResult(null); setChecked(filled.map((r) => r.id)); preview.mutate(); }}>{preview.isPending && <span className="spinner" aria-hidden="true" />} Kontrol et</button>
            {p && writable > 0 && (
              <ConfirmButton className="btn btn--primary" title="Tabloyu kaydet" confirmLabel="Kaydet"
                body={<>{p.new_count} yeni bölüm eklenecek, {p.update_count ?? 0} kayıtlı bölüm güncellenecek.{p.error_count > 0 && ` ${p.error_count} hatalı satır kaydedilmez, tabloda kalır.`} İşlem 7 gün içinde geri alınabilir.</>}
                onConfirm={() => save.mutateAsync(body())}>{writable} satırı kaydet</ConfirmButton>
            )}
          </div>
        </div>
      </div>

      {p && (
        <div aria-live="polite" className="stack">
          <div className="grid grid--kpi">
            <Kpi label="Yeni bölüm" tone="ok" icon={<Plus aria-hidden="true" />} value={p.new_count} note="eklenecek" />
            <Kpi label="Güncellenecek" tone={p.update_count ? "accent" : undefined} icon={<Pencil aria-hidden="true" />} value={p.update_count ?? 0} note={`${p.unchanged_count ?? 0} satırda değişiklik yok`} />
            <Kpi label="Hata" tone={p.error_count ? "danger" : "ok"} icon={p.error_count ? <AlertTriangle aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />} value={p.error_count} note={p.error_count ? "kaydedilmez, düzeltin" : "sorun yok"} />
            <Kpi label="Uyarı" tone={p.warning_count ? "warn" : undefined} icon={<AlertTriangle aria-hidden="true" />} value={p.warning_count} note="kaydedilir, kontrol edin" />
          </div>
          {p.land_share && <LandShareNote ls={p.land_share} />}
          {p.issues.length > 0 && (
            <div className="card">
              <div className="card__head"><span className="card__title">Sorunlar</span></div>
              <div className="card__body card__body--flush"><div className="table-wrap"><table className="data">
                <caption className="visually-hidden">Satır satır hata ve uyarılar</caption>
                <thead><tr><th scope="col">Satır</th><th scope="col">Sütun</th><th scope="col">Açıklama</th><th scope="col">Tür</th></tr></thead>
                <tbody>{p.issues.map((i, n) => (
                  <tr key={n}>
                    <td className="num">{i.row_number ? rows.findIndex((r) => r.id === checked[i.row_number! - 1]) + 1 || "—" : "—"}</td>
                    <td className="small">{i.column ?? "—"}</td><td>{i.message}</td>
                    <td><Badge tone={i.severity === "error" ? "danger" : "warn"}>{i.severity === "error" ? "Hata" : "Uyarı"}</Badge></td>
                  </tr>
                ))}</tbody>
              </table></div></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Aktarım sonrası arsa payı toplamı (C-06, C-19): payda tutmuyorsa uyarı. */
export function LandShareNote({ ls }: { ls: Schemas["LandShareOut"] }) {
  if (!ls.site_denominator_after && ls.file_denominators.length < 2) return null;
  const n = (v: number) => formatDecimal(String(v));
  return ls.mismatch || ls.file_denominators.length > 1 ? (
    <Alert tone="warn" title="Arsa payı kontrolü">
      {ls.file_denominators.length > 1 && <>Satırlarda birden çok payda var ({ls.file_denominators.map(n).join(", ")}). </>}
      {ls.site_denominator_after ? <>Kayıttan sonra arsa payları toplamı {n(ls.site_sum_after)}, payda {n(ls.site_denominator_after)} olacak.</> : <>Kayıttan sonra sitede tek bir payda kalmıyor.</>} Kayıt engellenmez; arsa payına göre dağıtılan giderler yanlış paylaşılır.
    </Alert>
  ) : null;
}

const ACTION = { create: ["ok", "Yeni"], update: ["info", "Güncellenecek"], unchanged: ["muted", "Değişiklik yok"], skip: ["muted", "Atlanacak"] } as const;

const TableRow = memo(function TableRow({ row, index, issues, plan, onCell, onPaste, onRemove }: {
  row: Row; index: number; issues?: Issue[]; plan?: Schemas["ImportRowOut"];
  onCell: (id: number, key: Key, v: string) => void; onPaste: (id: number, col: number, text: string) => void; onRemove: (id: number) => void;
}) {
  const failed = issues?.some((i) => i.severity === "error");
  const act = plan ? ACTION[plan.action ?? (plan.already_exists ? "skip" : "create")] : null;
  function onKeyDown(e: KeyboardEvent<HTMLElement>, col: number) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const tr = (e.currentTarget.closest("tr")?.[e.shiftKey ? "previousElementSibling" : "nextElementSibling"]) as HTMLElement | null;
    tr?.querySelector<HTMLElement>(`[data-col="${col}"]`)?.focus();
  }
  return (
    <tr>
      <th scope="row" className="sheet-grid__no">
        <span className="num">{index + 1}</span>
        {failed ? <Badge tone="danger">Hatalı</Badge> : act && <Badge tone={act[0]}>{act[1]}</Badge>}
      </th>
      {COLS.map((c, j) => {
        const mine = issues?.filter((i) => i.column === c.label);
        const bad = mine?.some((i) => i.severity === "error");
        const common = {
          "data-col": j, className: `field__input${mine?.length && !bad ? " is-warn" : ""}`, "aria-label": `${index + 1}. satır ${c.label}`,
          "aria-invalid": bad || undefined, title: mine?.map((i) => i.message).join(" ") || undefined, value: row.cells[c.key] ?? "",
          onKeyDown: (e: KeyboardEvent<HTMLElement>) => onKeyDown(e, j),
        };
        return (
          <td key={c.key}>
            {c.key === "usage" ? (
              <input size={1} {...common} list="ut-usage" autoComplete="off" onChange={(e) => onCell(row.id, c.key, e.target.value)} onPaste={(e) => handlePaste(e, row.id, j, onPaste)} />
            ) : (
              <input size={1} {...common} inputMode={c.numeric ? "decimal" : undefined} autoComplete="off" maxLength={100} onChange={(e) => onCell(row.id, c.key, e.target.value)} onPaste={(e) => handlePaste(e, row.id, j, onPaste)} />
            )}
          </td>
        );
      })}
      <td><button className="btn btn--ghost btn--sm btn--icon" type="button" aria-label={`${index + 1}. satırı sil`} title="Satırı sil" onClick={() => onRemove(row.id)}><Trash2 aria-hidden="true" /></button>
        {index === 0 && <datalist id="ut-usage">{USAGES.map((u) => <option key={u} value={unitUsage(u)} />)}</datalist>}</td>
    </tr>
  );
});

/** Tek hücrelik metin normal yapışır; sekme ya da satır içeren metin tabloya yayılır. */
function handlePaste(e: ClipboardEvent, id: number, col: number, onPaste: (id: number, col: number, text: string) => void) {
  const text = e.clipboardData.getData("text/plain");
  if (!/[\t\n]/.test(text.replace(/\r?\n$/, ""))) return;
  e.preventDefault();
  onPaste(id, col, text);
}
