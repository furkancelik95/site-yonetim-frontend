import { useEffect, useRef, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronUp, ExternalLink, X } from "lucide-react";
import { useSiteGet } from "../../api/hooks";
import type { Schemas } from "../../api/types";
import { Alert, Avatar, ErrorState, Loading, Money } from "../../components/ui";
import { formatArea } from "../../lib/format";
import { partyRole, unitUsage } from "../../lib/labels";
import { M, P, useSite } from "../../site/SiteContext";
import { WARN } from "./UnitDetailPage";

type Unit = Schemas["UnitDetail"];
type Overview = Schemas["UnitOverviewOut"];

/**
 * Hızlı bakış (A-GN-01 / C-18): listeden çıkmadan bir bölümün özeti.
 * Sağdan açılan pencere; Esc kapatır, ↑/↓ önceki/sonraki satıra geçer. Liste filtresi ve sayfası korunur.
 */
export function UnitQuickView({ unitId, position, onClose, onPrev, onNext }: {
  unitId: string;
  /** "3 / 50" gibi; listedeki yer */
  position?: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const { site, can, shows } = useSite();
  const ref = useRef<HTMLDialogElement>(null);
  const q = useSiteGet<Unit>(`/units/${unitId}`);
  const ov = useSiteGet<Overview>(`/units/${unitId}/overview`);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  function onKey(e: KeyboardEvent<HTMLDialogElement>) {
    // Yazı alanında ok tuşları kendi işini yapsın
    if ((e.target as HTMLElement).closest("input, select, textarea")) return;
    if (e.key === "ArrowUp" && onPrev) { e.preventDefault(); onPrev(); }
    if (e.key === "ArrowDown" && onNext) { e.preventDefault(); onNext(); }
  }

  const base = `/s/${site.slug}`;
  const u = q.data;
  const current = u?.parties.filter((p) => p.is_current) ?? [];
  const debt = ov.data?.balance != null && Number(ov.data.balance) > 0.005;
  return (
    <dialog ref={ref} className="dialog sheet" aria-labelledby="qv-title" onClose={onClose} onKeyDown={onKey}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <div className="sheet__head">
        <div>
          <h2 id="qv-title" className="dialog__title">{u ? `Bağımsız bölüm ${u.display_name}` : "Bağımsız bölüm"}</h2>
          {position && <div className="small muted">{position} · ↑ ↓ ile geçiş</div>}
        </div>
        <div className="row" style={{ gap: "var(--s-1)", flexWrap: "nowrap" }}>
          <button type="button" className="btn btn--ghost btn--sm btn--icon" aria-label="Önceki bölüm" title="Önceki bölüm (↑)" disabled={!onPrev} onClick={onPrev}><ChevronUp aria-hidden="true" /></button>
          <button type="button" className="btn btn--ghost btn--sm btn--icon" aria-label="Sonraki bölüm" title="Sonraki bölüm (↓)" disabled={!onNext} onClick={onNext}><ChevronDown aria-hidden="true" /></button>
          <button type="button" className="btn btn--ghost btn--sm btn--icon" aria-label="Kapat" title="Kapat (Esc)" onClick={() => ref.current?.close()}><X aria-hidden="true" /></button>
        </div>
      </div>
      <div className="sheet__body" aria-busy={q.isPending || undefined}>
        {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : u && (
          <>
            <p className="small muted mb-0">{[u.block.name + " blok", u.floor !== null && u.floor !== undefined ? `${u.floor}. kat` : null, u.unit_type?.name, unitUsage(u.usage), !u.is_active ? "Pasif" : null].filter(Boolean).join(" · ")}</p>
            {ov.data?.warnings.map((w) => <Alert key={w} tone="warn">{WARN[w] ?? w}</Alert>)}
            <dl className="facts">
              {ov.data?.balance != null && <div><dt>Bakiye</dt><dd><Money value={ov.data.balance} tone="balance" /> <span className="small muted">{debt ? "borç" : Number(ov.data.balance) < -0.005 ? "alacak" : "borç yok"}</span></dd></div>}
              <div><dt>Brüt alan</dt><dd>{formatArea(u.gross_area)}</dd></div>
              <div><dt>Net alan</dt><dd>{formatArea(u.net_area)}</dd></div>
              <div><dt>Arsa payı</dt><dd>{u.land_share_numerator && u.land_share_denominator ? `${u.land_share_numerator} / ${u.land_share_denominator}` : "—"}</dd></div>
              {ov.data && <div><dt>Araç</dt><dd>{ov.data.vehicles}</dd></div>}
              {ov.data && <div><dt>Hane üyesi</dt><dd>{ov.data.household}</dd></div>}
              {ov.data && (shows(M.packages, P.packages)) && <div><dt>Bekleyen kargo</dt><dd>{ov.data.packages_waiting}</dd></div>}
            </dl>
            <div>
              <div className="sheet__label">Malik ve oturanlar</div>
              {current.length === 0 ? <p className="small muted mb-0">Kayıtlı kişi yok.</p> : (
                <ul className="sheet__list">
                  {current.map((p) => (
                    <li key={p.id} className="cell-person">
                      <Avatar name={p.person.full_name} size="sm" soft />
                      <span><span className="cell-main">{p.person.full_name}</span> <span className="small muted">· {partyRole(p.role)}{p.role === "owner" && p.share_percent && p.share_percent !== "100.00" ? ` %${p.share_percent}` : ""}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
      <div className="dialog__foot sheet__foot">
        {can(P.paymentRecord) && <Link className="btn" to={`${base}/tahsilat`}>Tahsilat kaydet</Link>}
        {shows(M.requests, P.requestsCreate) && <Link className="btn" to={`${base}/talepler`}>Talep aç</Link>}
        <Link className="btn btn--primary" to={`${base}/daireler/${unitId}`}><ExternalLink aria-hidden="true" /> Kartı aç</Link>
      </div>
    </dialog>
  );
}
