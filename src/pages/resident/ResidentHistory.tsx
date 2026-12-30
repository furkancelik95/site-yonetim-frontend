import { useState } from "react";
import { Car, Package } from "lucide-react";
import { useSiteGet } from "../../api/hooks";
import type { Page, Schemas } from "../../api/types";
import { Badge, Empty, ErrorState, Loading, Pager, Segmented } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { gateDirection, packageStatus, packageTone, plateResult, plateResultTone } from "../../lib/labels";

/** Araç geçişlerim (A-SK-01): yalnız kendi bölümünün araçları; misafir plakaları dahil. */
export function MyGateLogs() {
  const [f, setF] = useState({ direction: "", from: "", to: "", page: 1 });
  const q = useSiteGet<Page<Schemas["MyGateLogOut"]>>("/resident/gate-logs", { direction: f.direction || undefined, from: f.from || undefined, to: f.to || undefined, page: f.page, page_size: 20 });
  const set = (x: Partial<typeof f>) => setF((p) => ({ ...p, page: 1, ...x }));
  return (
    <div>
      <div className="section-title">Geçişlerim</div>
      <div className="card">
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          <Segmented label="Yön" value={f.direction} onChange={(v) => set({ direction: v })} options={[{ value: "", label: "Tümü" }, { value: "in", label: "Giriş" }, { value: "out", label: "Çıkış" }]} />
          <div className="grid grid--2">
            <div className="field"><label className="field__label" htmlFor="gl-from">Başlangıç</label><input id="gl-from" className="field__input" type="date" max={f.to || undefined} value={f.from} onChange={(e) => set({ from: e.target.value })} /></div>
            <div className="field"><label className="field__label" htmlFor="gl-to">Bitiş</label><input id="gl-to" className="field__input" type="date" min={f.from || undefined} value={f.to} onChange={(e) => set({ to: e.target.value })} /></div>
          </div>
          {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
            <Empty title="Geçiş kaydı yok" icon={<Car aria-hidden="true" />}>{f.direction || f.from || f.to ? "Süzgece uyan geçiş yok; tarihleri ya da yönü değiştirin." : "Araçlarınızın kapı geçişleri burada görünür."}</Empty>
          ) : q.data.items.map((g) => (
            <div key={g.id} className="r-item"><div style={{ flex: 1, minWidth: 0 }}>
              <div className="r-item__title">{gateDirection(g.direction)}{g.plate && <> · <span className="mono">{g.plate}</span></>} <Badge tone={plateResultTone(g.result)}>{plateResult(g.result)}</Badge></div>
              <div className="r-item__meta">{formatDateTime(g.at)} · {g.unit_name}{g.gate_name && ` · ${g.gate_name}`}</div>
            </div></div>
          ))}
        </div>
        {q.data && q.data.total > q.data.page_size && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={(p) => setF((x) => ({ ...x, page: p }))} /></div>}
      </div>
    </div>
  );
}

/** Kargolarım (A-SK-02): bekleyen ve teslim edilmiş kargolar. */
export function MyPackages() {
  const [f, setF] = useState({ status: "", page: 1 });
  const q = useSiteGet<Page<Schemas["MyPackageHistoryOut"]>>("/resident/packages/history", { status: f.status || undefined, page: f.page, page_size: 20 });
  return (
    <div>
      <div className="section-title">Kargolarım</div>
      <div className="card">
        <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
          <Segmented label="Kargo durumu" value={f.status} onChange={(v) => setF({ status: v, page: 1 })} options={[{ value: "", label: "Tümü" }, { value: "waiting", label: "Bekleyen" }, { value: "delivered", label: "Teslim edilen" }]} />
          {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.items.length === 0 ? (
            <Empty title="Kargo kaydı yok" icon={<Package aria-hidden="true" />}>Güvenliğin sizin için teslim aldığı kargolar burada görünür.</Empty>
          ) : q.data.items.map((p) => (
            <div key={p.id} className="r-item"><div style={{ flex: 1, minWidth: 0 }}>
              <div className="r-item__title">{p.carrier ?? "Kargo"} <Badge tone={packageTone(p.status)}>{packageStatus(p.status)}</Badge></div>
              <div className="r-item__meta">Geliş {formatDateTime(p.received_at)} · {p.unit_name}{p.delivered_at && ` · teslim ${formatDateTime(p.delivered_at)}`}{p.delivered_to && ` · alan ${p.delivered_to}`}</div>
              {p.pickup_code && <div className="small">Teslim kodu <strong className="mono">{p.pickup_code}</strong></div>}
            </div></div>
          ))}
        </div>
        {q.data && q.data.total > q.data.page_size && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={(p) => setF((x) => ({ ...x, page: p }))} /></div>}
      </div>
    </div>
  );
}
