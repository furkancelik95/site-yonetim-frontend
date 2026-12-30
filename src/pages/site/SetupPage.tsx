import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CheckCircle2, Circle, ClipboardCheck, ListChecks, ListOrdered, Rocket, Wallet } from "lucide-react";
import { useSiteGet, useSiteMutation } from "../../api/hooks";
import type { Schemas } from "../../api/types";
import { Alert, Badge, ConfirmButton, ErrorState, Kpi, Loading, PageHead } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { useSite } from "../../site/SiteContext";
import { setupUnitIssue } from "../../lib/labels";

type Setup = Schemas["SetupOut"];

/** [başlık, açıklama, bağlantı, alt bağlantılar, bu adımı tamamlayan kontrol maddeleri (backend setup.py anahtarları)] */
const STEPS: [string, string, string | null, [string, string][] | undefined, string[]][] = [
  ["Tesis bilgileri", "Ad, tip, adres; platform yöneticisi açar", null, undefined, []],
  ["Yapı", "Bloklar, bölüm tipleri, ortak alanlar", "yapi", undefined, ["structure"]],
  ["Bölümler ve kişiler", "Excel'den aktar ya da elle gir", "iceri-aktar", undefined, ["owners", "shares", "land_share"]],
  // Otomatik tahakkuk anahtarı Tahakkuk sayfasının altında; her iş kendi ekranına bağlansın (C-17)
  ["Finans", "Banka hesabı, işletme projesi, otomatik tahakkuk", null, [["Kasa ve banka", "kasa"], ["İşletme projesi", "isletme-projesi"], ["Otomatik tahakkuk", "tahakkuk"]], ["bank", "charge_rule", "opening"]],
  ["Kullanıcılar ve onaylar", "Personel rolleri, onay kuralları", "kullanicilar", undefined, ["manager", "mfa", "approvals"]],
  ["Modüller ve kayıt yöntemleri", "Açık modüller, davet / QR / site kodu", "moduller", undefined, ["registration"]],
  ["KVKK ve iletişim", "Aydınlatma metni; SMS ve bildirim gönderimi K5 ile", "kayit-basvurulari", undefined, ["kvkk"]],
];

/**
 * Kurulum ve canlıya geçiş (YAP-01). Belgedeki sihirbaz adımları mevcut ekranlara bağlantı; canlıya geçiş
 * kontrol listesi gerçek veriden hesaplanır. Finans modu: Mod P (platform). Mod K (KiviERP) ortak kararı (A-01).
 */
export function SetupPage() {
  const { site } = useSite();
  const q = useSiteGet<Setup>("/setup");
  const goLive = useSiteMutation<Record<string, never>, Schemas["GoLiveOut"]>("POST", "/setup/go-live");
  if (q.isPending) return <Loading label="Kontrol listesi hesaplanıyor…" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  const base = `/s/${site.slug}`;
  const required = s.checklist.filter((c) => c.required), optional = s.checklist.filter((c) => !c.required);
  const done = required.filter((c) => c.ok).length;
  const optDone = optional.filter((c) => c.ok).length;
  const pct = required.length ? Math.round((done / required.length) * 100) : 100;
  // Adım durumu (C-17): adımın zorunlu maddeleri tamamsa adım tamam; ilk eksik adım "sıradaki"
  const byKey = new Map(s.checklist.map((c) => [c.key, c]));
  const stepState = STEPS.map(([, , , , keys]) => {
    const items = keys.map((k) => byKey.get(k)).filter((c): c is NonNullable<typeof c> => !!c);
    const missing = items.filter((c) => c.required && !c.ok).length;
    return { missing, ok: missing === 0, optionalMissing: items.filter((c) => !c.required && !c.ok).length };
  });
  const stepsDone = stepState.filter((x) => x.ok).length;
  const nextIdx = stepState.findIndex((x) => !x.ok);
  const next = nextIdx >= 0 ? STEPS[nextIdx]! : null;
  const nextLink = next ? (next[2] ?? next[3]?.[0]?.[1] ?? null) : null;
  return (
    <div className="stack">
      <PageHead
        title="Kurulum ve canlıya geçiş"
        subtitle="Tesisi adım adım canlıya hazırlayın. Kurulumdaki tesiste sakin daveti gönderilmez."
        actions={<>
          {s.status === "live" ? <Badge tone="ok">Canlı{s.went_live_at ? ` · ${formatDateTime(s.went_live_at)}` : ""}</Badge> : <Badge tone="warn">Kurulumda</Badge>}
        </>}
      />
      <div className="grid grid--kpi rise">
        <Kpi label="Durum" icon={<Rocket aria-hidden="true" />} tone={s.status === "live" ? "ok" : "warn"} value={s.status === "live" ? "Canlı" : "Kurulumda"} note={s.went_live_at ? formatDateTime(s.went_live_at) : "sakin daveti kapalı"} />
        <Kpi label="Zorunlu maddeler" icon={<ClipboardCheck aria-hidden="true" />} tone={s.ready ? "ok" : undefined} value={`${done}/${required.length}`} note={s.ready ? "tamam" : `%${pct} tamamlandı`} />
        <Kpi label="İsteğe bağlı" icon={<ListChecks aria-hidden="true" />} value={`${optDone}/${optional.length}`} note="canlıya geçişi engellemez" />
      </div>
      {s.status !== "live" && next && (
        <Alert tone="info" title={`Sıradaki adım: ${nextIdx + 1}. ${next[0]}`}>
          {stepState[nextIdx]!.missing > 0 ? `${stepState[nextIdx]!.missing} zorunlu madde eksik. ` : ""}{next[1]}.{" "}
          {nextLink && <Link className="btn btn--sm btn--primary" to={`${base}/${nextLink}`}>Adıma git <ArrowRight aria-hidden="true" /></Link>}
        </Alert>
      )}
      <div className="grid grid--2">
        <div className="card">
          <div className="card__head">
            <span className="card__icon card__icon--accent"><ListOrdered aria-hidden="true" /></span><span className="card__title">Adımlar</span>
            <span className="card__meta ml-auto">{stepsDone}/{STEPS.length} adım</span>
          </div>
          <div className="card__body">
            <ol className="stepbar" aria-label={`Kurulum ilerlemesi: ${STEPS.length} adımın ${stepsDone} tanesi tamam`}>
              {STEPS.map(([t], i) => <li key={t} className={`stepbar__item${stepState[i]!.ok ? " stepbar__item--ok" : ""}${i === nextIdx ? " stepbar__item--current" : ""}`} aria-current={i === nextIdx ? "step" : undefined}><span className="visually-hidden">{t}: {stepState[i]!.ok ? "tamam" : "eksik"}</span></li>)}
            </ol>
            <ol className="setup-steps">{STEPS.map(([t, d, link, subs], i) => (
              <li key={t} aria-current={i === nextIdx ? "step" : undefined}>
                <span className={`setup-steps__no${stepState[i]!.ok ? " setup-steps__no--ok" : ""}`} aria-hidden="true">{stepState[i]!.ok ? <CheckCircle2 /> : i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="strong">{link ? <Link to={`${base}/${link}`}>{t}</Link> : t} {stepState[i]!.ok ? <Badge tone="ok">Tamam</Badge> : <Badge tone="warn">{stepState[i]!.missing} eksik</Badge>}</div>
                  <div className="small muted">{d}</div>
                  {subs && <div className="small row" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>{subs.map(([l, to]) => <Link key={to} to={`${base}/${to}`}>{l}</Link>)}</div>}
                </div>
              </li>
            ))}</ol>
          </div>
        </div>
        <div className="card">
          <div className="card__head"><span className="card__icon card__icon--ok"><Wallet aria-hidden="true" /></span><span className="card__title">Finans modu</span></div>
          <div className="card__body stack" style={{ gap: "var(--s-2)" }}>
            <div className="kv"><span className="kv__k">Seçili mod</span><span className="kv__v"><Badge tone="info">Mod P — platform</Badge></span></div>
            <p className="small mb-0">Aidat, tahakkuk, cari, tahsilat ve makbuz platformda; muhasebeleştirme muhasebe programına fiş aktarımıyla (K7).</p>
            <p className="small muted mb-0">Mod K (KiviERP entegre) ortakların kararını ve Kivi görüşmesini bekliyor (A-01). Geçiş dönem sonunda sihirbazla yapılacak.</p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <span className="card__icon card__icon--accent"><ClipboardCheck aria-hidden="true" /></span>
          <span className="card__title">Canlıya geçiş kontrol listesi</span>
          <span className="card__meta ml-auto">{done}/{required.length} zorunlu madde</span>
          <div className="progress" role="img" aria-label={`Zorunlu maddelerin %${pct} tamamlandı`} style={{ width: "7rem" }}><div className="progress__fill" style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="card__body card__body--flush">
          <ul className="checklist">
            {[...required, ...optional].map((c) => (
              <li key={c.key} className={`checklist__item${c.ok ? " checklist__item--ok" : ""}`}>
                {c.ok ? <CheckCircle2 aria-hidden="true" className="checklist__icon checklist__icon--ok" /> : <Circle aria-hidden="true" className="checklist__icon" />}
                <div className="checklist__main">
                  <div><span className="strong">{c.label}</span>{!c.required && <span className="small muted"> · isteğe bağlı</span>}<span className="visually-hidden">{c.ok ? " — tamam" : " — eksik"}</span></div>
                  <div className="small muted">{c.detail}</div>
                  {!!c.units?.length && (
                    <div className="row small" style={{ gap: "var(--s-2)", marginTop: "var(--s-1)" }}>
                      {c.units.map((u) => <Link key={`${u.id}-${u.issue}`} className="btn btn--sm" to={`${base}/daireler/${u.id}`}>{u.display_name}<span className="muted"> · {setupUnitIssue(u.issue)}</span></Link>)}
                    </div>
                  )}
                </div>
                {c.key === "opening" && !c.ok && <OpeningReconciled />}
                {c.link && !c.ok && <Link className="btn btn--sm" to={`${base}/${c.link}`}>Git</Link>}
              </li>
            ))}
          </ul>
        </div>
        <div className="card__foot row row--between">
          <span className="small muted">{s.ready ? "Zorunlu maddeler tamam." : "Zorunlu maddeler tamamlanmadan canlıya alınamaz."}</span>
          {s.status === "setup" ? (
            <ConfirmButton className="btn btn--primary" disabled={!s.ready} title="Tesisi canlıya al" confirmLabel="Canlıya al" body="Tesis 'Canlı' olur; sakin davetleri ve başvurular açılır. Açılış bakiyesi mutabakatının imzalı olduğundan emin olun." onConfirm={() => goLive.mutateAsync({})}><Rocket aria-hidden="true" /> Canlıya al</ConfirmButton>
          ) : <span className="small">Tesis canlı.</span>}
        </div>
      </div>
      {!s.ready && s.status === "setup" && <Alert tone="info">Eksik maddelerin yanındaki "Git" bağlantısı ilgili ekrana götürür; liste her açılışta yeniden hesaplanır.</Alert>}
    </div>
  );
}

/** Açılış bakiyesi aktarım yerine elle girildiyse: imzalı mutabakat beyanı (denetimli). */
function OpeningReconciled() {
  const [note, setNote] = useState("");
  const m = useSiteMutation<{ note: string }, Setup>("POST", "/setup/opening-reconciled");
  return (
    <ConfirmButton className="btn btn--ghost btn--sm" title="Açılış bakiyesi mutabakatı yapıldı" confirmLabel="İşaretle"
      body={<div className="field"><label className="field__label" htmlFor="recon-note">Açıklama *</label><input id="recon-note" className="field__input" maxLength={300} placeholder="ör. 01.10.2026 tarihli imzalı mutabakat tutanağı" value={note} onChange={(e) => setNote(e.target.value)} /><span className="field__hint">Eski sistem bakiyeleri aktarıldı ve toplam tutturuldu; beyan denetim kaydına yazılır.</span></div>}
      onConfirm={() => { if (note.trim().length < 3) throw new Error("Açıklama yazın."); return m.mutateAsync({ note: note.trim() }); }}>
      Mutabakat yapıldı
    </ConfirmButton>
  );
}
