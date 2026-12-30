import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MailPlus, Plus, ShieldCheck, UserCog, UserPlus, X } from "lucide-react";
import { useMe } from "../../auth/AuthContext";
import { get } from "../../api/client";
import { usePlatformMutation } from "../../api/platformHooks";
import type { Page, Schemas } from "../../api/types";
import { InvitationNotice } from "../../components/InvitationNotice";
import { Alert, Avatar, Badge, ConfirmButton, ErrorState, Field, FormError, Loading, PageHead, Pager, SubmitButton, fieldError } from "../../components/ui";
import { formatDateTime } from "../../lib/format";

type User = Schemas["PlatformUserOut"];
type Role = Schemas["PlatformRoleOut"];
type Invitation = Schemas["MemberInvitationOut"];

export const usePlatformRoles = () => useQuery({ queryKey: ["platform", "roles"], queryFn: () => get<Role[]>("/platform/roles") });

/** Platform ekibi (B-PY-01, B-MF-02/03): davetle kullanıcı, rol, erişim ve destek personelinin siteleri. */
export function PlatformTeamPage() {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [sent, setSent] = useState<{ name: string; invitation: Invitation } | null>(null);
  const roles = usePlatformRoles();
  const q = useQuery({ queryKey: ["platform", "users", page], queryFn: () => get<Page<User>>("/platform/users", { page, page_size: 50 }), placeholderData: keepPreviousData });
  return (
    <div className="stack">
      <PageHead title="Platform ekibi" subtitle="Ekip üyesi platform panelini rolünün izinleriyle kullanır; hiçbir sitenin üyesi değildir."
        actions={<button className="btn btn--primary" type="button" aria-expanded={adding} onClick={() => setAdding((v) => !v)}><UserPlus aria-hidden="true" /> Kullanıcı ekle</button>} />
      {sent && (
        <div className="card">
          <div className="card__head"><span className="card__icon card__icon--accent"><MailPlus aria-hidden="true" /></span><span className="card__title">{sent.name} davet edildi</span><button className="btn btn--ghost btn--sm ml-auto" type="button" onClick={() => setSent(null)}>Kapat</button></div>
          <div className="card__body"><InvitationNotice invitation={sent.invitation} /></div>
        </div>
      )}
      {adding && <AddUserForm roles={roles.data ?? []} onDone={(r) => { setAdding(false); if (r) setSent({ name: r.user.full_name, invitation: r.invitation }); }} />}

      <div className="card">
        <div className="card__head"><span className="card__icon card__icon--accent"><UserCog aria-hidden="true" /></span><span className="card__title">Kullanıcılar</span>{q.data && <span className="card__meta ml-auto">{q.data.total} kişi</span>}</div>
        <div className="card__body card__body--flush">
          {q.isPending || roles.isPending ? <Loading /> : q.isError ? <div className="card__body"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div> : (
            <div className="table-wrap">
              <table className="data">
                <caption className="visually-hidden">Platform ekibi, rolleri ve atandıkları siteler</caption>
                <thead><tr><th scope="col">Kişi</th><th scope="col">Rol</th><th scope="col">Siteler</th><th scope="col">Son giriş</th><th scope="col"><span className="visually-hidden">İşlem</span></th></tr></thead>
                <tbody>{q.data.items.map((u) => <UserRow key={u.id} u={u} roles={roles.data ?? []} onInvited={(invitation) => setSent({ name: u.full_name, invitation })} />)}</tbody>
              </table>
            </div>
          )}
        </div>
        {q.data && <div className="card__foot"><Pager page={q.data.page} pageSize={q.data.page_size} total={q.data.total} onPage={setPage} /></div>}
      </div>

      <details className="card">
        <summary className="card__head" style={{ cursor: "pointer" }}><span className="card__icon"><ShieldCheck aria-hidden="true" /></span><span className="card__title">Roller ne yapabilir?</span></summary>
        <div className="card__body stack" style={{ gap: "var(--s-4)" }}>
          {roles.isError ? <ErrorState error={roles.error} /> : (roles.data ?? []).map((r) => (
            <div key={r.key}>
              <div className="strong">{r.name}</div>
              <p className="small muted mb-0">{r.description}</p>
              <div className="row mt-2" style={{ gap: "var(--s-1)", flexWrap: "wrap" }}>{r.permissions.map((p) => <Badge key={p.key}>{p.description}</Badge>)}</div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function AddUserForm({ roles, onDone }: { roles: Role[]; onDone: (r?: Schemas["PlatformUserCreatedOut"]) => void }) {
  const [f, setF] = useState<Schemas["PlatformUserIn"]>({ full_name: "", email: "", platform_role: "support" });
  const m = usePlatformMutation<Schemas["PlatformUserIn"], Schemas["PlatformUserCreatedOut"]>("POST", "/users", { onSuccess: onDone });
  const role = roles.find((r) => r.key === f.platform_role);
  return (
    <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); m.mutate({ ...f, full_name: f.full_name.trim(), email: f.email.trim().toLowerCase() }); }}>
      <div className="card__head"><span className="card__icon card__icon--accent"><UserPlus aria-hidden="true" /></span><span className="card__title">Yeni ekip üyesi</span><span className="card__meta ml-auto">Parolasını davet bağlantısından kendisi belirler</span></div>
      <div className="card__body stack" style={{ gap: "var(--s-3)" }}>
        <FormError error={m.error} />
        <div className="grid grid--kpi">
          <Field label="Ad soyad" required error={fieldError(m.error, "full_name")}>{(p) => <input {...p} className="field__input" maxLength={120} value={f.full_name} onChange={(e) => setF((x) => ({ ...x, full_name: e.target.value }))} />}</Field>
          <Field label="E-posta" required error={fieldError(m.error, "email")}>{(p) => <input {...p} className="field__input" type="email" autoComplete="off" value={f.email} onChange={(e) => setF((x) => ({ ...x, email: e.target.value }))} />}</Field>
          <Field label="Rol" hint={role?.description} error={fieldError(m.error, "platform_role")}>{(p) => <select {...p} className="field__input" value={f.platform_role} onChange={(e) => setF((x) => ({ ...x, platform_role: e.target.value as Role["key"] }))}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select>}</Field>
        </div>
      </div>
      <div className="card__foot row" style={{ gap: "var(--s-2)" }}>
        <SubmitButton busy={m.isPending} disabled={f.full_name.trim().length < 3 || !f.email.trim()}>Davet gönder</SubmitButton>
        <button className="btn btn--ghost" type="button" onClick={() => onDone()}>Vazgeç</button>
      </div>
    </form>
  );
}

function UserRow({ u, roles, onInvited }: { u: User; roles: Role[]; onInvited: (i: Invitation) => void }) {
  const self = useMe().user_id === u.id;
  const scoped = roles.find((r) => r.key === u.platform_role)?.site_scoped ?? false;
  const access = usePlatformMutation<{ is_active: boolean }, User>("PATCH", `/users/${u.id}`);
  const resend = usePlatformMutation<Record<string, never>, Invitation>("POST", `/users/${u.id}/resend-invitation`, { onSuccess: onInvited });
  return (
    <tr>
      <td><div className="cell-person"><Avatar name={u.full_name} size="sm" soft /><div><div className="cell-main">{u.full_name} {self && <Badge tone="info">Siz</Badge>} {!u.is_active && <Badge tone="danger">Kapalı</Badge>} {u.invitation_pending && <Badge tone="warn">Davet bekliyor</Badge>}</div><div className="cell-sub">{u.email ?? "—"}</div></div></div></td>
      <td className="small">{u.role_name}</td>
      <td className="small">{scoped ? <SiteAssignments u={u} /> : <span className="muted">Atama gerekmez</span>}</td>
      <td className="small nowrap">{u.last_login_at ? formatDateTime(u.last_login_at) : "—"}</td>
      <td>
        <div className="row" style={{ justifyContent: "flex-end", gap: "var(--s-1)" }}>
          {u.invitation_pending && <button className="btn btn--ghost btn--sm" type="button" disabled={resend.isPending} onClick={() => resend.mutate({})}>Daveti yenile</button>}
          {!self && <RoleButton u={u} roles={roles} />}
          {!self && (
            <ConfirmButton className="btn btn--ghost btn--sm" danger={u.is_active} title={u.is_active ? "Erişim kapatılsın mı?" : "Erişim açılsın mı?"} confirmLabel={u.is_active ? "Erişimi kapat" : "Erişimi aç"}
              body={<p className="mb-0"><strong>{u.full_name}</strong> {u.is_active ? "platform paneline giremez. Kayıtları ve atamaları durur; erişim sonra yeniden açılabilir." : "platform paneline yeniden girebilir."}</p>}
              onConfirm={() => access.mutateAsync({ is_active: !u.is_active })}>{u.is_active ? "Erişimi kapat" : "Erişimi aç"}</ConfirmButton>
          )}
        </div>
      </td>
    </tr>
  );
}

function RoleButton({ u, roles }: { u: User; roles: Role[] }) {
  const [role, setRole] = useState(u.platform_role);
  const m = usePlatformMutation<{ platform_role: Role["key"] }, User>("PATCH", `/users/${u.id}`);
  return (
    <ConfirmButton className="btn btn--ghost btn--sm" title={`${u.full_name} — rol`} confirmLabel="Kaydet" confirmDisabled={role === u.platform_role} onOpen={() => { setRole(u.platform_role); m.reset(); }}
      body={<Field label="Rol" hint={roles.find((r) => r.key === role)?.description} error={fieldError(m.error, "platform_role")}>{(p) => <select {...p} className="field__input" value={role} onChange={(e) => setRole(e.target.value as Role["key"])}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select>}</Field>}
      onConfirm={() => m.mutateAsync({ platform_role: role })}>Rol</ConfirmButton>
  );
}

/** Destek personeli yalnız atandığı sitelerin biletlerini görür (B-MF-03). */
function SiteAssignments({ u }: { u: User }) {
  const [open, setOpen] = useState(false);
  const [siteId, setSiteId] = useState("");
  const ov = useQuery({ queryKey: ["platform", "overview", "all"], queryFn: () => get<Schemas["OverviewOut"]>("/platform/overview", { page: 1, page_size: 200 }), enabled: open });
  const add = usePlatformMutation<{ site_id: string }, User>("POST", `/users/${u.id}/sites`);
  const remove = usePlatformMutation<{ site_id: string }, User>("DELETE", (v) => `/users/${u.id}/sites/${v.site_id}`);
  const free = (ov.data?.sites.items ?? []).filter((s) => !u.sites.some((x) => x.site_id === s.id));
  return (
    <div className="row" style={{ gap: "var(--s-1)", flexWrap: "wrap" }}>
      {u.sites.length === 0 && <Badge tone="warn">Atanmış site yok</Badge>}
      {u.sites.map((s) => (
        <span key={s.site_id} className="row" style={{ gap: 0 }}>
          <Badge tone="info">{s.site_name}</Badge>
          <ConfirmButton className="btn btn--ghost btn--icon btn--sm" label={`${s.site_name} atamasını kaldır`} danger title="Site ataması kaldırılsın mı?" confirmLabel="Kaldır"
            body={<p className="mb-0"><strong>{u.full_name}</strong> artık <strong>{s.site_name}</strong> biletlerini görmez.</p>}
            onConfirm={() => remove.mutateAsync({ site_id: s.site_id })}><X aria-hidden="true" /></ConfirmButton>
        </span>
      ))}
      <ConfirmButton className="btn btn--ghost btn--sm" title={`${u.full_name} — site ata`} confirmLabel="Ata" confirmDisabled={!siteId} onOpen={() => { setOpen(true); setSiteId(""); add.reset(); }}
        body={ov.isError ? <ErrorState error={ov.error} /> : open && ov.data && free.length === 0 ? <Alert tone="info">Atanabilecek başka site yok.</Alert> : (
          <Field label="Site" error={fieldError(add.error, "site_id")}>{(p) => <select {...p} className="field__input" value={siteId} disabled={!ov.data} onChange={(e) => setSiteId(e.target.value)}><option value="">{ov.data ? "Seçin" : "Yükleniyor…"}</option>{free.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}</Field>
        )}
        onConfirm={() => add.mutateAsync({ site_id: siteId })}><Plus aria-hidden="true" /> Site ata</ConfirmButton>
    </div>
  );
}
