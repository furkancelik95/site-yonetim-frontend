import { Link, useParams } from "react-router";
import { Building2, Car, Contact, KeyRound, Wallet } from "lucide-react";
import { useSiteGet } from "../../api/hooks";
import type { Schemas } from "../../api/types";
import { CustomValuesCard } from "../../components/CustomValuesCard";
import { MaskedContact } from "../../components/MaskedContact";
import { ViewAsButton } from "../../components/ViewAs";
import { Badge, Empty, ErrorState, IconChip, Kpi, Loading, PageHead } from "../../components/ui";
import { formatDate, formatDecimal } from "../../lib/format";
import { accountKind, partyRole, vehicleKind, vehicleStatus, vehicleStatusTone } from "../../lib/labels";
import { P, useSite } from "../../site/SiteContext";

type Detail = Schemas["PersonDetailOut"];

/** Kişi ayrıntısı (A-KS-05): bağlı bölümler, araçlar ve cari hesaplar tek sayfada. İzin yoksa liste `null` gelir ve kart gizlenir. */
export function PersonDetailPage() {
  const { personId = "" } = useParams();
  const { site, can } = useSite();
  const q = useSiteGet<Detail>(`/people/${personId}`);
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data;
  const base = `/s/${site.slug}`;
  const current = p.units?.filter((u) => u.is_current) ?? [];
  return (
    <div className="stack">
      <PageHead title={p.full_name} subtitle={p.current_roles.length ? p.current_roles.map(partyRole).join(", ") : "Güncel bir bölüm ilişkisi yok"}
        actions={<><Link className="btn" to={`${base}/kisiler`}>Kişiler</Link>{can(P.viewAsResident) && site.access_mode !== "view_as" && <ViewAsButton personId={p.id} personName={p.full_name} />}</>} />
      <div className="grid grid--kpi rise">
        {p.units && <Kpi label="Bağımsız bölüm" icon={<Building2 aria-hidden="true" />} value={current.length} note={p.units.length > current.length ? `${p.units.length - current.length} geçmiş ilişki` : "güncel ilişki"} />}
        {p.vehicles && <Kpi label="Araç" icon={<Car aria-hidden="true" />} value={p.vehicles.length} note="kayıtlı plaka" />}
        {p.accounts && <Kpi label="Cari hesap" icon={<Wallet aria-hidden="true" />} value={p.accounts.length} note="tutarlar ekstrede" />}
        <Kpi label="Uygulama girişi" icon={<KeyRound aria-hidden="true" />} small value={p.has_login ? "Var" : "Yok"} tone={p.has_login ? "ok" : undefined} note={p.has_login ? "hesabıyla giriş yapabilir" : "henüz hesap açılmamış"} />
      </div>
      <div className="card">
        <div className="card__head"><span className="card__icon card__icon--accent"><Contact aria-hidden="true" /></span><span className="card__title">İletişim</span></div>
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          {p.phone || p.email ? <MaskedContact personId={p.id} phone={p.phone} email={p.email} /> : <span className="small">Görüntülenebilecek telefon ya da e-posta yok.</span>}
          {(p.phone || p.email) && <p className="small muted mb-0">Telefon ve e-posta maskelidir; "Göster" denetim kaydına yazılır.</p>}
          <CustomValuesCard entity="person" id={p.id} />
        </div>
      </div>
      {p.units && (
        <div className="card">
          <div className="card__head"><span className="card__icon card__icon--accent"><Building2 aria-hidden="true" /></span><span className="card__title">Bağımsız bölümler</span></div>
          <div className="card__body card__body--flush">
            {p.units.length === 0 ? <Empty title="Bağlı bölüm yok">Kişiyi bir bölüme bağlamak için bölüm kartındaki "Kişi ekle"yi kullanın.</Empty> : (
              <div className="table-wrap"><table className="data">
                <caption className="visually-hidden">Kişinin bağımsız bölümleri</caption>
                <thead><tr><th scope="col">Bölüm</th><th scope="col">İlişki</th><th scope="col">Başlangıç</th><th scope="col">Bitiş</th><th scope="col">Durum</th></tr></thead>
                <tbody>{p.units.map((u) => (
                  <tr key={u.party_id}>
                    <td><Link className="cell-main" to={`${base}/daireler/${u.unit_id}`}>{u.unit_name}</Link></td>
                    <td className="small">{partyRole(u.role)}{u.role === "owner" && Number(u.share_percent) !== 100 && <span className="muted"> · %{formatDecimal(u.share_percent)}</span>}</td>
                    <td className="small nowrap">{formatDate(u.start_date)}</td><td className="small nowrap">{formatDate(u.end_date)}</td>
                    <td><Badge tone={u.is_current ? "ok" : "muted"}>{u.is_current ? "Güncel" : "Güncel değil"}</Badge></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      )}
      {p.accounts && p.accounts.length > 0 && (
        <div className="card">
          <div className="card__head"><span className="card__icon card__icon--ok"><Wallet aria-hidden="true" /></span><span className="card__title">Cari hesaplar</span></div>
          <div className="card__body card__body--flush"><div className="table-wrap"><table className="data">
            <caption className="visually-hidden">Kişinin cari hesapları</caption>
            <thead><tr><th scope="col">Bölüm</th><th scope="col">Hesap</th><th scope="col">Referans</th><th scope="col"><span className="visually-hidden">İşlem</span></th></tr></thead>
            <tbody>{p.accounts.map((a) => (
              <tr key={a.id}>
                <td className="cell-main">{a.unit_name}</td>
                <td className="small">{accountKind(a.kind)} {a.is_closed && <Badge>Kapalı</Badge>}</td>
                <td className="mono xs">{a.reference_code}</td>
                <td className="right">{can(P.financeRead) && <Link className="btn btn--sm" to={`${base}/cari/${a.id}`} aria-label={`${a.reference_code} ekstresi`}>Ekstre</Link>}</td>
              </tr>
            ))}</tbody>
          </table></div></div>
        </div>
      )}
      {p.vehicles && p.vehicles.length > 0 && (
        <div className="card">
          <div className="card__head"><span className="card__icon card__icon--accent"><Car aria-hidden="true" /></span><span className="card__title">Araçlar</span></div>
          <div className="card__body card__body--flush"><div className="table-wrap"><table className="data">
            <caption className="visually-hidden">Kişinin araçları</caption>
            <thead><tr><th scope="col">Plaka</th><th scope="col">Bölüm</th><th scope="col">Tür</th><th scope="col">Durum</th></tr></thead>
            <tbody>{p.vehicles.map((v) => (
              <tr key={v.id}>
                <td><div className="cell-chip"><IconChip tone={v.status === "inactive" ? "muted" : undefined}><Car /></IconChip><div><div className="cell-main mono">{v.plate_display}</div>{(v.brand_model || v.color) && <div className="cell-sub">{[v.brand_model, v.color].filter(Boolean).join(" · ")}</div>}</div></div></td>
                <td className="small"><Link to={`${base}/daireler/${v.unit_id}`}>{v.unit_name}</Link></td>
                <td className="small">{vehicleKind(v.kind)}</td>
                <td><Badge tone={vehicleStatusTone(v.status)}>{vehicleStatus(v.status)}</Badge></td>
              </tr>
            ))}</tbody>
          </table></div></div>
        </div>
      )}
    </div>
  );
}
