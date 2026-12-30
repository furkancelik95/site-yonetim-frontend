import { useAuth } from "../auth/AuthContext";
import type { Me } from "../api/types";

/** Platform ekibi izinleri (backend docs/05 §5a). Gizlemek güvenlik değildir; asıl kontrol backend'de. */
export const PP = {
  admin: "platform.admin",
  overviewRead: "platform.overview.read",
  customersRead: "platform.customers.read",
  customersManage: "platform.customers.manage",
  tickets: "platform.support.tickets",
  assign: "platform.support.assign",
  knowledge: "platform.knowledge.manage",
  indexValues: "platform.index_values.manage",
  users: "platform.users.manage",
} as const;

/** Ekip üyesinin izni var mı. Alan hiç gelmiyorsa (eski backend) üye platform yöneticisidir. */
export function platformCan(me: Me | null | undefined, permission: string): boolean {
  if (!me?.is_platform_admin) return false;
  return me.platform_permissions === undefined || me.platform_permissions.includes(permission);
}

export function usePlatformCan(): (permission: string) => boolean {
  const { me } = useAuth();
  return (p) => platformCan(me, p);
}
