import type { SiteDetail } from "../site/SiteContext";
import { formatDate } from "../lib/format";
import { Alert } from "./ui";

/** Pasif site: kayıtlar okunur, yazma istekleri backend'de 403 `site_inactive` ile reddedilir. */
export function InactiveSiteBanner({ site }: { site: SiteDetail }) {
  if (site.is_active !== false) return null;
  return (
    <div style={{ marginBottom: "var(--s-4)" }}>
    <Alert tone="warn" title={`Bu site pasif${site.deactivated_at ? ` (${formatDate(site.deactivated_at)} tarihinden beri)` : ""}`}>
      Kayıtları görebilirsiniz, yeni kayıt ve değişiklik yapılamaz. Yeniden açılması için hizmet sağlayıcınızla görüşün.
    </Alert>
    </div>
  );
}
