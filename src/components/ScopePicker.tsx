import { useSiteGet } from "../api/hooks";
import type { Page, Schemas } from "../api/types";
import { scopeKind, unitUsage } from "../lib/labels";

type Block = Schemas["BlockOut"];
type UnitType = Schemas["UnitTypeOut"];

export type ScopeKind = "whole_site" | "blocks" | "unit_types" | "usage";
export interface Scope {
  scope_kind: ScopeKind;
  scope_block_ids: string[];
  scope_unit_type_ids: string[];
  scope_usage: string | null;
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/**
 * Bir gider kaleminin hangi bölümlere dağıtılacağı: tüm site, seçili bloklar, bölüm tipleri, kullanım türü.
 * "Yalnız asansörlü bloklar" kısayolu, asansör bakımının asansörsüz bloğa yazılmasını önler (C-05).
 */
export function ScopePicker({ value, onChange, error, idPrefix = "scope" }: { value: Scope; onChange: (v: Scope) => void; error?: string; idPrefix?: string }) {
  const blocks = useSiteGet<Page<Block>>("/blocks", { page_size: 200 });
  const unitTypes = useSiteGet<Page<UnitType>>("/unit-types", { page_size: 200 });
  const set = (patch: Partial<Scope>) => onChange({ ...value, ...patch });
  const elevatorIds = (blocks.data?.items ?? []).filter((b) => b.has_elevator).map((b) => b.id);
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="field__label">Kapsam</legend>
      <div className="row" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
        {(["whole_site", "blocks", "unit_types", "usage"] as const).map((k) => (
          <label key={k} className="check"><input type="radio" name={`${idPrefix}-kind`} checked={value.scope_kind === k} onChange={() => set({ scope_kind: k })} /> {scopeKind(k)}</label>
        ))}
      </div>
      {value.scope_kind === "blocks" && (
        <div className="stack" style={{ gap: "var(--s-2)", marginTop: "var(--s-2)" }}>
          <div className="row" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
            {(blocks.data?.items ?? []).map((b) => (
              <label key={b.id} className="check"><input type="checkbox" checked={value.scope_block_ids.includes(b.id)} onChange={() => set({ scope_block_ids: toggle(value.scope_block_ids, b.id) })} /> {b.name}{b.has_elevator ? <span className="muted small"> · asansörlü</span> : null}</label>
            ))}
          </div>
          {elevatorIds.length > 0 && (
            <div><button type="button" className="btn btn--sm" onClick={() => set({ scope_block_ids: elevatorIds })}>Yalnız asansörlü bloklar ({elevatorIds.length})</button></div>
          )}
        </div>
      )}
      {value.scope_kind === "unit_types" && (
        <div className="row" style={{ gap: "var(--s-3)", flexWrap: "wrap", marginTop: "var(--s-2)" }}>
          {(unitTypes.data?.items ?? []).map((t) => <label key={t.id} className="check"><input type="checkbox" checked={value.scope_unit_type_ids.includes(t.id)} onChange={() => set({ scope_unit_type_ids: toggle(value.scope_unit_type_ids, t.id) })} /> {t.name}</label>)}
        </div>
      )}
      {value.scope_kind === "usage" && (
        <div className="field" style={{ marginTop: "var(--s-2)", maxWidth: "20rem" }}>
          <label className="field__label" htmlFor={`${idPrefix}-usage`}>Kullanım türü</label>
          <select id={`${idPrefix}-usage`} className="field__input" value={value.scope_usage ?? ""} onChange={(e) => set({ scope_usage: e.target.value || null })}>
            <option value="">Seçin</option>
            {["residential", "commercial", "storage", "parking"].map((u) => <option key={u} value={u}>{unitUsage(u)}</option>)}
          </select>
        </div>
      )}
      {error && <span className="field__error" role="alert">{error}</span>}
    </fieldset>
  );
}
