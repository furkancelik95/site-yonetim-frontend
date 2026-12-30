import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CirclePause, CirclePlay, Trash2, XCircle } from "lucide-react";
import { get } from "../../api/client";
import { usePlatformMutation } from "../../api/platformHooks";
import type { Schemas } from "../../api/types";
import { Alert, Badge, ConfirmButton, ErrorState, Field, Loading, fieldError } from "../../components/ui";
import { formatDate } from "../../lib/format";

type Site = Schemas["SiteUsageOut"];

/** Sitenin yaşam durumu: kurulumda / canlı / pasif. */
export function SiteStatus({ s }: { s: Pick<Site, "is_active" | "lifecycle_status" | "deactivated_at" | "went_live_at"> }) {
  if (!s.is_active) return <><Badge tone="danger">Pasif</Badge>{s.deactivated_at && <div className="cell-sub">{formatDate(s.deactivated_at)}</div>}</>;
  if (s.lifecycle_status === "setup") return <Badge tone="warn">Kurulumda</Badge>;
  return <><Badge tone="ok">Canlı</Badge>{s.went_live_at && <div className="cell-sub">{formatDate(s.went_live_at)}</div>}</>;
}

/** Pasife al / aktife al / sil (A-ST-01, A-ST-04, C-23). Yalnız platform yöneticisi görür. */
export function SiteLifecycleActions({ s }: { s: Site }) {
  return (
    <>
      {s.is_active ? <DeactivateButton s={s} /> : <ActivateButton s={s} />}
      {s.can_delete && <DeleteButton s={s} />}
    </>
  );
}

function DeactivateButton({ s }: { s: Site }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const pre = useQuery({
    queryKey: ["platform", "deactivation-check", s.id],
    queryFn: () => get<Schemas["DeactivationPrecheckOut"]>(`/platform/sites/${s.id}/deactivation-check`),
    enabled: open,
    staleTime: 0,
  });
  const m = usePlatformMutation<{ reason: string }, unknown>("POST", `/sites/${s.id}/deactivate`);
  const blockers = (pre.data?.checks ?? []).filter((c) => c.blocking && c.count > 0);
  return (
    <ConfirmButton className="btn btn--ghost btn--sm" danger title={`${s.name} pasife alınsın mı?`} confirmLabel="Pasife al"
      onOpen={() => setOpen(true)} onClose={() => { setOpen(false); setReason(""); m.reset(); }} confirmDisabled={!pre.data?.can_deactivate}
      body={
        <div className="stack" style={{ gap: "var(--s-3)" }}>
          <p className="mb-0">Veri silinmez ve okunabilir kalır; yeni kayıt girilemez, otomatik tahakkuk ve gecikme çalışmaz. Site sonra yeniden aktife alınabilir.</p>
          {!open || pre.isPending ? <Loading label="Açık işlemler denetleniyor…" /> : pre.isError ? <ErrorState error={pre.error} onRetry={() => pre.refetch()} /> : (
            <>
              <ul className="checklist stack" aria-label="Pasife alma ön kontrolü">
                {pre.data.checks.map((c) => {
                  const bad = c.blocking && c.count > 0;
                  return (
                    <li key={c.key} className="row" style={{ gap: "var(--s-2)", flexWrap: "nowrap" }}>
                      {bad ? <XCircle aria-hidden="true" className="text-danger" /> : <CheckCircle2 aria-hidden="true" className="text-ok" />}
                      <span>{c.label}</span>
                      <span className="ml-auto num strong">{c.count}</span>
                    </li>
                  );
                })}
              </ul>
              {blockers.length > 0
                ? <Alert tone="warn" title="Şu an pasife alınamaz">Yukarıda sayısı sıfır olmayan işlemler kapanınca pasife alabilirsiniz.</Alert>
                : <Field label="Gerekçe" required error={fieldError(m.error, "reason")}>{(p) => <input {...p} className="field__input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>}
            </>
          )}
        </div>
      }
      onConfirm={() => { if (reason.trim().length < 3) throw new Error("Gerekçe yazın."); return m.mutateAsync({ reason: reason.trim() }); }}>
      <CirclePause aria-hidden="true" /> Pasife al
    </ConfirmButton>
  );
}

function ActivateButton({ s }: { s: Site }) {
  const [reason, setReason] = useState("");
  const m = usePlatformMutation<{ reason: string | null }, unknown>("POST", `/sites/${s.id}/activate`);
  return (
    <ConfirmButton className="btn btn--sm" title={`${s.name} yeniden aktife alınsın mı?`} confirmLabel="Aktife al"
      body={
        <div className="stack" style={{ gap: "var(--s-3)" }}>
          <p className="mb-0">Site yeniden kayda açılır; otomatik tahakkuk ve gecikme çalışmaya devam eder.</p>
          <Field label="Açıklama" error={fieldError(m.error, "reason")}>{(p) => <input {...p} className="field__input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        </div>
      }
      onConfirm={() => m.mutateAsync({ reason: reason.trim() || null })}>
      <CirclePlay aria-hidden="true" /> Aktife al
    </ConfirmButton>
  );
}

function DeleteButton({ s }: { s: Site }) {
  const [f, setF] = useState({ confirm_slug: "", reason: "" });
  const m = usePlatformMutation<typeof f, unknown>("POST", `/sites/${s.id}/delete`);
  return (
    <ConfirmButton className="btn btn--ghost btn--sm" danger title={`${s.name} silinsin mi?`} confirmLabel="Siteyi sil"
      onClose={() => { setF({ confirm_slug: "", reason: "" }); m.reset(); }} confirmDisabled={f.confirm_slug.trim() !== s.slug}
      body={
        <div className="stack" style={{ gap: "var(--s-3)" }}>
          <p className="mb-0">Site platform listesinden ve kullanıcı menülerinden kalkar. Bu ekrandan geri alınamaz.</p>
          <Field label="Onay için site adresini yazın" required hint={<>Beklenen: <span className="mono">{s.slug}</span></>} error={fieldError(m.error, "confirm_slug")}>
            {(p) => <input {...p} className="field__input mono" autoComplete="off" value={f.confirm_slug} onChange={(e) => setF((x) => ({ ...x, confirm_slug: e.target.value }))} />}
          </Field>
          <Field label="Gerekçe" required error={fieldError(m.error, "reason")}>{(p) => <input {...p} className="field__input" maxLength={300} value={f.reason} onChange={(e) => setF((x) => ({ ...x, reason: e.target.value }))} />}</Field>
        </div>
      }
      onConfirm={() => { if (f.reason.trim().length < 3) throw new Error("Gerekçe yazın."); return m.mutateAsync({ confirm_slug: f.confirm_slug.trim(), reason: f.reason.trim() }); }}>
      <Trash2 aria-hidden="true" /> Sil
    </ConfirmButton>
  );
}
