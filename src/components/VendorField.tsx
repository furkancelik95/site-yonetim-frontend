import { useId, useState } from "react";
import { X } from "lucide-react";
import { useSiteGet } from "../api/hooks";
import type { Page, Schemas } from "../api/types";
import { useDebounced } from "../lib/hooks";

type Vendor = Schemas["VendorOut"];

export interface VendorValue {
  /** Bağlı tedarikçi kartı; boşsa `name` serbest metindir. */
  id: string | null;
  name: string;
}

/**
 * Tedarikçi alanı (B-GD-03): yazdıkça tedarikçi kartları önerilir, seçilen kart kayda bağlanır.
 * Kart seçilmezse yazılan ad serbest metin olarak kalır.
 */
export function VendorField({ label, value, onChange, error, required, hint }: { label: string; value: VendorValue; onChange: (v: VendorValue) => void; error?: string; required?: boolean; hint?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const q = useDebounced(value.name.trim(), 250);
  const r = useSiteGet<Page<Vendor>>("/vendors", { q, status: "active", page_size: 6 }, { enabled: open && !value.id && q.length > 1 });
  const list = r.data?.items ?? [];
  if (value.id) {
    return (
      <div className="field">
        <span className="field__label">{label}{required && " *"}</span>
        <div className="row" style={{ gap: "var(--s-2)", minHeight: 44 }}>
          <span className="badge badge--info" style={{ fontSize: ".875rem", padding: "6px 10px" }}>{value.name}</span>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => onChange({ id: null, name: "" })}><X aria-hidden="true" /> Değiştir</button>
        </div>
        {error && <span className="field__error" role="alert">{error}</span>}
      </div>
    );
  }
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}{required && " *"}</label>
      <input id={id} className="field__input" autoComplete="off" maxLength={120} value={value.name} aria-invalid={error ? true : undefined} aria-describedby={`${id}-h`}
        onFocus={() => setOpen(true)} onChange={(e) => { setOpen(true); onChange({ id: null, name: e.target.value }); }} />
      <span className="field__hint" id={`${id}-h`}>{hint ?? "Kartı varsa listeden seçin; yoksa yazdığınız ad kaydedilir."}</span>
      {error && <span className="field__error" role="alert">{error}</span>}
      {open && q.length > 1 && list.length > 0 && (
        <div className="card" role="group" aria-label="Tedarikçi kartları" style={{ marginTop: "var(--s-1)", maxHeight: 260, overflowY: "auto" }}>
          {list.map((v) => (
            <button key={v.id} type="button" className="demo-account" style={{ borderRadius: 0, border: 0, borderBottom: "1px solid var(--line)", width: "100%" }} onClick={() => { onChange({ id: v.id, name: v.name }); setOpen(false); }}>
              <span className="demo-account__row"><span className="demo-account__role">{v.name}</span>{v.category && <span className="small muted">{v.category}</span>}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
