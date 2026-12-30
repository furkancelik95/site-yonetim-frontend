import { PP, usePlatformCan } from "../site/platformAccess";
import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// Test gelen kutusu yalnız geliştirme/demo derlemesinde menüde (backend üretimde 404 döner).
const SHOW_TEST_INBOX = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === "true";
import { Link, NavLink, useLocation } from "react-router";
import {
  AlertTriangle,
  ArrowDownToLine,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Car,
  ClipboardCheck,
  Contact,
  DoorOpen,
  ClipboardList,
  FileCheck2,
  FileOutput,
  FolderOpen,
  Gauge,
  HelpCircle,
  Hammer,
  FileSignature,
  FileSpreadsheet,
  History,
  IdCard,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  LifeBuoy,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  Lock,
  Megaphone,
  Menu,
  MessageSquareText,
  Receipt,
  Scale,
  ReceiptText,
  Rocket,
  Route,
  Settings2,
  Siren,
  ShoppingCart,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  TextCursorInput,
  Truck,
  Umbrella,
  Timer,
  UserPlus,
  Users,
  Vote,
  Wallet,
  Wrench,
  Cog,
  UserCog,
  FileBarChart,
  ChevronDown,
  Star,
} from "lucide-react";
import { useAuth, useMe } from "../auth/AuthContext";
import { useMeGet } from "../api/hooks";
import type { Schemas } from "../api/types";
import { SupportSessionBanner } from "../pages/site/SupportPages";
import { InactiveSiteBanner } from "../components/InactiveSiteBanner";
import { NotificationBell } from "../components/NotificationBell";
import { QuickSearch } from "../components/QuickSearch";
import { Avatar } from "../components/ui";
import { initials } from "../lib/format";
import { M, P, type SiteCtx } from "../site/SiteContext";

function Item({ to, icon, label, end, external, keepFrom }: { to: string; icon: ReactNode; label: string; end?: boolean; external?: boolean; keepFrom?: boolean }) {
  // keepFrom: Destek gibi bağlama ihtiyaç duyan ekranlar, kullanıcının geldiği sayfayı (state.from) alır.
  const loc = useLocation();
  const from = loc.pathname === to ? (loc.state as { from?: string } | null)?.from : loc.pathname;
  if (external) {
    return (
      <a className="navlink" href={to} target="_blank" rel="noopener">
        {icon} <span>{label}</span>
      </a>
    );
  }
  const fav = useContext(FavContext);
  const starred = fav?.has(to) ?? false;
  return (
    <div className={`navrow${starred ? " navrow--fav" : ""}`}>
      <NavLink className="navlink" to={to} end={end} state={keepFrom && from ? { from } : undefined}>
        {icon} <span>{label}</span>
      </NavLink>
      {fav && (
        <button type="button" className="navrow__star" aria-pressed={starred} title={starred ? "Favorilerden çıkar" : "Favorilere ekle"} aria-label={`${label}: ${starred ? "favorilerden çıkar" : "favorilere ekle"}`} onClick={() => fav.toggle(to, label)}>
          <Star aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// --- Favoriler (A-GN-03) -----------------------------------------------------------------
// Kullanıcının sık kullandığı ekranlar; kullanıcı + site başına bu cihazda saklanır (jeton değil,
// yalnız menü tercihi). Sunucuda tercih ucu yok; gelirse buradan taşınır.
type Fav = { to: string; label: string };
interface FavApi { list: Fav[]; has: (to: string) => boolean; toggle: (to: string, label: string) => void }
const FavContext = createContext<FavApi | null>(null);

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* özel gezinme: yalnız bu oturumda */ }
}

function useFavorites(key: string): FavApi {
  const [list, setList] = useState<Fav[]>(() => readJson<Fav[]>(key, []));
  useEffect(() => { setList(readJson<Fav[]>(key, [])); }, [key]);
  return {
    list,
    has: (to) => list.some((f) => f.to === to),
    toggle: (to, label) => setList((cur) => {
      const next = cur.some((f) => f.to === to) ? cur.filter((f) => f.to !== to) : [...cur, { to, label }];
      writeJson(key, next);
      return next;
    }),
  };
}

/** Menüdeki site bağlantısında okunmamış bildirim sayısı; yalnız renkle değil sayı ve metinle. */
export function SiteUnread({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="badge badge--info ml-auto" title={`${count} okunmamış bildirim`}>
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="visually-hidden">, {count} okunmamış bildirim</span>
    </span>
  );
}

// --- Açılır-kapanır menü grupları (A-GN-04) ----------------------------------------------
// Etkin ekranı içeren grup her zaman açık başlar; kullanıcının açıp kapadığı bu cihazda hatırlanır.
const NAV_KEY = "sy:nav:open";

function Group({ label, children, collapsible = true }: { label: string; children: ReactNode; collapsible?: boolean }) {
  const loc = useLocation();
  const items = Children.toArray(children).filter(isValidElement);
  const active = items.some((c) => {
    const to = (c.props as { to?: string }).to;
    return !!to && (loc.pathname === to || loc.pathname.startsWith(to + "/"));
  });
  const [open, setOpen] = useState<boolean>(() => readJson<Record<string, boolean>>(NAV_KEY, {})[label] ?? false);
  useEffect(() => { if (active) setOpen(true); }, [active]);
  if (items.length === 0) return null;
  if (!collapsible) {
    return (
      <div className="sidebar__group">
        <div className="sidebar__label" data-label={label}>{label}</div>
        {children}
      </div>
    );
  }
  const id = `nav-${label.toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/g, "-")}`;
  function toggle() {
    setOpen((v) => {
      const saved = readJson<Record<string, boolean>>(NAV_KEY, {});
      writeJson(NAV_KEY, { ...saved, [label]: !v });
      return !v;
    });
  }
  return (
    <div className="sidebar__group">
      <button type="button" className="sidebar__label sidebar__toggle" data-label={label} aria-expanded={open} aria-controls={id} onClick={toggle}>
        <span>{label}</span>
        <span className="sidebar__count" aria-hidden="true">{items.length}</span>
        <ChevronDown aria-hidden="true" className="sidebar__chev" />
      </button>
      <div id={id} hidden={!open}>{children}</div>
    </div>
  );
}

/** Müşteri paneli menüsü: izin + modül durumuna göre (referans _Layout.cshtml ile aynı). */
function SiteNav({ ctx }: { ctx: SiteCtx }) {
  const { site, can, shows } = ctx;
  const base = `/s/${site.slug}`;
  // Toplantı, anket ve personel ayrı modüller (general-assembly, surveys, staff); kapalıysa menüde yok
  const meetings = shows(M.generalAssembly, P.meetingsRead);
  const surveys = shows(M.surveys, P.announcementsRead);
  const staff = shows(M.staff, P.peopleRead);
  const me = useMe();
  const fav = useFavorites(`sy:fav:${me.user_id}:${site.slug}`);
  return (
    <FavContext.Provider value={fav}>
      {fav.list.length > 0 && (
        <Group label="Favoriler" collapsible={false}>
          {fav.list.map((f) => <Item key={f.to} to={f.to} icon={<Star aria-hidden="true" />} label={f.label} end={f.to === base} />)}
        </Group>
      )}
      <Group label={site.name} collapsible={false}>
        {can(P.financeRead) && <Item to={base} end icon={<LayoutDashboard aria-hidden="true" />} label="Bugün" />}
      </Group>
      <Group label={"Yapı ve kişiler"}>
        {can(P.unitsRead) && <Item to={`${base}/daireler`} icon={<Building2 aria-hidden="true" />} label="Daireler" />}
        {can(P.unitsManage) && <Item to={`${base}/yapi`} icon={<Layers aria-hidden="true" />} label="Yapı" />}
        {can(P.peopleRead) && <Item to={`${base}/kisiler`} icon={<Contact aria-hidden="true" />} label="Kişiler" />}
        {can(P.unitsRead) && <Item to={`${base}/araclar`} icon={<Car aria-hidden="true" />} label="Araçlar" />}
        {can(P.peopleManage) && <Item to={`${base}/kayit-basvurulari`} icon={<UserPlus aria-hidden="true" />} label="Sakin Kaydı" />}
        {can(P.unitsManage) && <Item to={`${base}/iceri-aktar`} icon={<FileSpreadsheet aria-hidden="true" />} label="İçeri Aktar" />}
      </Group>
      <Group label={"Finans"}>
        {can(P.financeRead) && <Item to={`${base}/borclular`} icon={<AlertTriangle aria-hidden="true" />} label="Borçlular" />}
        {can(P.paymentRecord) && <Item to={`${base}/tahsilat`} icon={<Wallet aria-hidden="true" />} label="Tahsilat" />}
        {can(P.paymentRecord) && can(P.cashManage) && <Item to={`${base}/banka-aktarim`} icon={<ArrowDownToLine aria-hidden="true" />} label="Banka Aktarımı" />}
        {can(P.financeRead) && <Item to={`${base}/tahakkuk`} icon={<ClipboardList aria-hidden="true" />} label="Tahakkuk" />}
        {can(P.financeRead) && <Item to={`${base}/isletme-projesi`} icon={<Receipt aria-hidden="true" />} label="İşletme Projesi" />}
        {can(P.cashRead) && <Item to={`${base}/kasa`} icon={<Landmark aria-hidden="true" />} label="Kasa ve Banka" />}
        {can(P.financeRead) && <Item to={`${base}/aidat-kurallari`} icon={<Scale aria-hidden="true" />} label="Aidat Kuralları" />}
        {can(P.financeRead) && <Item to={`${base}/odeme-planlari`} icon={<CalendarRange aria-hidden="true" />} label="Ödeme Planları" />}
        {can(P.financeRead) && <Item to={`${base}/ek-ucretler`} icon={<ReceiptText aria-hidden="true" />} label="Dönem Dışı Ücretler" />}
        {can(P.financeRead) && <Item to={`${base}/donem-kapanisi`} icon={<Lock aria-hidden="true" />} label="Dönem Kapanışı" />}
        {can(P.financeRead) && <Item to={`${base}/muhasebe-aktarimi`} icon={<FileOutput aria-hidden="true" />} label="Muhasebe Aktarımı" />}
        {can(P.chargePost) && <Item to={`${base}/ayarlar/finans`} icon={<Settings2 aria-hidden="true" />} label="Finans Ayarları" />}
      </Group>
      <Group label={"Gider ve satın alma"}>
        {can(P.expensesRead) && <Item to={`${base}/giderler`} icon={<Inbox aria-hidden="true" />} label="Giderler" />}
        {can(P.expensesRead) && <Item to={`${base}/satin-alma`} icon={<ShoppingCart aria-hidden="true" />} label="Satın Alma" />}
        {can(P.expensesRead) && <Item to={`${base}/tedarikciler`} icon={<Truck aria-hidden="true" />} label="Tedarikçiler" />}
        {can(P.expensesRead) && <Item to={`${base}/sozlesmeler`} icon={<FileSignature aria-hidden="true" />} label="Sözleşmeler" />}
        {can(P.expensesRead) && <Item to={`${base}/sigorta`} icon={<Umbrella aria-hidden="true" />} label="Sigorta ve Hasar" />}
        {can(P.inventoryRead) && <Item to={`${base}/demirbas`} icon={<Boxes aria-hidden="true" />} label="Demirbaş ve Stok" />}
        {can(P.inventoryRead) && <Item to={`${base}/teknik-varliklar`} icon={<Cog aria-hidden="true" />} label="Teknik Varlıklar" />}
      </Group>
      <Group label={"Operasyon"}>
        <Item to={`${base}/guvenlik`} icon={<ShieldCheck aria-hidden="true" />} label="Güvenlik" />
        {(shows(M.requests, P.requestsRead) || shows(M.requests, P.requestsAssigned)) && <Item to={`${base}/talepler`} icon={<Wrench aria-hidden="true" />} label="Talepler" />}
        {shows(M.requests, P.requestsAssign) && <Item to={`${base}/tadilat-tasinma`} icon={<Hammer aria-hidden="true" />} label="Tadilat ve Taşınma" />}
        {(can(P.requestsAssign) || shows(M.visitors, P.visitors)) && <Item to={`${base}/anahtarlar`} icon={<KeyRound aria-hidden="true" />} label="Anahtar ve Emanet" />}
        {(shows(M.reservations, P.requestsAssign) || shows(M.reservations, P.visitors)) && <Item to={`${base}/rezervasyon`} icon={<CalendarCheck aria-hidden="true" />} label="Rezervasyon" />}
        {(can(P.requestsRead) || can(P.requestsAssigned)) && <Item to={`${base}/gorevler`} icon={<ListTodo aria-hidden="true" />} label="Rutin Görevler" />}
        {(can(P.requestsAssign) || can(P.requestsAssigned)) && <Item to={`${base}/denetimler`} icon={<ClipboardCheck aria-hidden="true" />} label="Denetim Listeleri" />}
        {can(P.unitsManage) && <Item to={`${base}/sayaclar`} icon={<Gauge aria-hidden="true" />} label="Sayaçlar" />}
        {(can(P.announcementsPublish) || can(P.securityIncidents) || can(P.visitors)) && <Item to={`${base}/acil-durum`} icon={<Siren aria-hidden="true" />} label="Acil Durum" />}
        {shows(M.visitors, P.securityIncidents) && can(P.modulesManage) && <Item to={`${base}/devriye`} icon={<Route aria-hidden="true" />} label="Devriye" />}
      </Group>
      <Group label={"İletişim ve toplantı"}>
        <Item to={`${base}/duyurular`} icon={<Megaphone aria-hidden="true" />} label="Duyurular" />
        {can(P.announcementsPublish) && <Item to={`${base}/bildirim-sablonlari`} icon={<MessageSquareText aria-hidden="true" />} label="Bildirim Şablonları" />}
        {can(P.notificationsManage) && <Item to={`${base}/sms-hesabi`} icon={<MessageSquareText aria-hidden="true" />} label="SMS Hesabı ve Gönderim" />}
        {surveys && <Item to={`${base}/anketler`} icon={<Vote aria-hidden="true" />} label="Anketler" />}
        {meetings && <Item to={`${base}/toplantilar`} icon={<CalendarDays aria-hidden="true" />} label="Toplantılar" />}
        {meetings && <Item to={`${base}/karar-defteri`} icon={<BookOpen aria-hidden="true" />} label="Karar Defteri" />}
        {shows(M.documents, P.documentsRead) && <Item to={`${base}/dokumanlar`} icon={<FolderOpen aria-hidden="true" />} label="Belgeler" />}
      </Group>
      <Group label={"Personel"}>
        {staff && <Item to={`${base}/personel`} icon={<IdCard aria-hidden="true" />} label="Personel" />}
        {staff && <Item to={`${base}/vardiya`} icon={<CalendarClock aria-hidden="true" />} label="Vardiya Planı" />}
        {shows(M.staff, P.staffManage) && <Item to={`${base}/izinler`} icon={<CalendarOff aria-hidden="true" />} label="İzinler" />}
        {(shows(M.staff, P.staffManage) || shows(M.staff, P.financeRead)) && <Item to={`${base}/puantaj`} icon={<Timer aria-hidden="true" />} label="Puantaj" />}
        {shows(M.staff) && <Item to={`${base}/vardiyam`} icon={<CalendarClock aria-hidden="true" />} label="Vardiyam" />}
      </Group>
      <Group label={"Raporlar"}>
        {can(P.reportsRead) && <Item to={`${base}/raporlar`} icon={<BarChart3 aria-hidden="true" />} label="Raporlar" />}
        {(can(P.reportsRead) || can(P.transparencyManage)) && <Item to={`${base}/seffaflik-raporu`} icon={<FileBarChart aria-hidden="true" />} label="Şeffaflık Raporu" />}
        {(can(P.financeRead) || can(P.requestsRead) || can(P.auditRead) || can(P.expensesRead)) && <Item to={`${base}/rapor-katalogu`} icon={<BarChart3 aria-hidden="true" />} label="Rapor Kataloğu" />}
        {(can(P.chargePost) || can(P.auditRead)) && <Item to={`${base}/denetim-paketi`} icon={<FileCheck2 aria-hidden="true" />} label="Denetim Paketi" />}
      </Group>
      <Group label={"Yönetim ve ayarlar"}>
        <Item to={`${base}/onaylar`} icon={<ClipboardCheck aria-hidden="true" />} label="Onaylar" />
        {can(P.approvalRulesRead) && <Item to={`${base}/onay-kurallari`} icon={<ListChecks aria-hidden="true" />} label="Onay Kuralları" />}
        {can(P.membersManage) && <Item to={`${base}/kullanicilar`} icon={<Users aria-hidden="true" />} label="Kullanıcılar" />}
        {can(P.membersManage) && <Item to={`${base}/roller`} icon={<UserCog aria-hidden="true" />} label="Roller ve yetkiler" />}
        {can(P.modulesManage) && <Item to={`${base}/moduller`} icon={<SlidersHorizontal aria-hidden="true" />} label="Modüller" />}
        {can(P.modulesManage) && shows(M.visitors, P.visitors) && <Item to={`${base}/ayarlar/guvenlik`} icon={<DoorOpen aria-hidden="true" />} label="Güvenlik Ayarları" />}
        {can(P.modulesManage) && <Item to={`${base}/ayarlar/ozel-alanlar`} icon={<TextCursorInput aria-hidden="true" />} label="Özel Alanlar" />}
        {can(P.privacyManage) && <Item to={`${base}/kvkk`} icon={<ShieldCheck aria-hidden="true" />} label="KVKK" />}
        {can(P.auditRead) && <Item to={`${base}/denetim`} icon={<History aria-hidden="true" />} label="Denetim Kaydı" />}
        {can(P.modulesManage) && <Item to={`${base}/kurulum`} icon={<Rocket aria-hidden="true" />} label="Kurulum" />}
        {(can(P.membersManage) || can(P.financeRead) || can(P.modulesManage)) && <Item to={`${base}/destek`} icon={<LifeBuoy aria-hidden="true" />} label="Destek" keepFrom />}
        <Item to={`${base}/yardim`} icon={<HelpCircle aria-hidden="true" />} label="Yardım" />
      </Group>
    </FavContext.Provider>
  );
}

const PLATFORM_ROLE: Record<string, string> = { admin: "Platform yöneticisi", support: "Destek ekibi", developer: "Yazılım geliştirme", accounting: "Muhasebe", sales: "Müşteri ilişkileri" };

export function AppShell({ siteCtx, platform, title, children }: { siteCtx?: SiteCtx; platform?: boolean; title?: string; children: ReactNode }) {
  const me = useMe();
  const { logout } = useAuth();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);

  // Sayfa değişince dar ekran menüsü kapanır ve odak ana içeriğe gider (ekran okuyucu için).
  useEffect(() => {
    setNavOpen(false);
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [location.pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNavOpen(false);
        menuBtn.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  // Sitede: ana rol + diğer roller (P18 çoklu rol; tamamı ipucunda). Site dışında (portföy)
  // yönetim şirketindeki rol gösterilir.
  // Sitelere göre okunmamış bildirim (GET /me/notifications/summary): "Siteler" listesinde rozet
  const pcan = usePlatformCan();
  const unread = useMeGet<Schemas["SiteUnreadOut"][]>("/notifications/summary", undefined, { enabled: !platform && me.sites.length > 1, refetchInterval: 60_000 });
  const unreadBySite = new Map((unread.data ?? []).map((u) => [u.site_id, u.unread_count]));
  const siteRoles = siteCtx?.roles ?? [];
  const siteRole = siteRoles.length
    ? siteRoles[0] + (siteRoles.length > 1 ? ` +${siteRoles.length - 1}` : "")
    : me.sites.find((s) => s.organization_role)?.organization_role ?? undefined;
  const roleTitle = siteRoles.length > 1 ? `Rolleriniz: ${siteRoles.join(", ")}` : undefined;
  return (
    <>
      <a className="skip-link" href="#main">
        İçeriğe geç
      </a>
      <div className="shell" data-nav-open={navOpen}>
        <aside className={`sidebar${platform ? " sidebar--platform" : ""}`} id="ana-menu">
          <Link className="sidebar__brand" to={platform ? "/yonetim" : "/"} style={{ textDecoration: "none", color: "inherit" }}>
            <span className={`sidebar__mark${platform ? " sidebar__mark--platform" : ""}`} aria-hidden="true">
              SY
            </span>
            <span>
              <span className="sidebar__name">SiteYönetimi</span>
              <br />
              <span className="sidebar__sub">{platform ? "Platform yönetimi" : "Site yönetimi"}</span>
            </span>
          </Link>

          <nav className="sidebar__nav" aria-label="Ana menü">
            {platform ? (
              <Group label="Platform" collapsible={false}>
                <Item to="/yonetim" end icon={<BarChart3 aria-hidden="true" />} label="Genel bakış" />
                {pcan(PP.customersManage) && <Item to="/yonetim/musteri-ekle" icon={<Building2 aria-hidden="true" />} label="Müşteri ekle" />}
                {pcan(PP.customersManage) && <Item to="/yonetim/site-ac" icon={<Building2 aria-hidden="true" />} label="Site aç" />}
                {pcan(PP.customersRead) && <Item to="/yonetim/musteri-takibi" icon={<CalendarClock aria-hidden="true" />} label="Müşteri takibi" />}
                {pcan(PP.users) && <Item to="/yonetim/ekip" icon={<UserCog aria-hidden="true" />} label="Platform ekibi" />}
                {pcan(PP.indexValues) && <Item to="/yonetim/endeksler" icon={<BarChart3 aria-hidden="true" />} label="Endeks değerleri" />}
                {pcan(PP.tickets) && <Item to="/yonetim/destek" icon={<LifeBuoy aria-hidden="true" />} label="Destek" />}
                {pcan(PP.knowledge) && <Item to="/yonetim/bilgi-bankasi" icon={<HelpCircle aria-hidden="true" />} label="Bilgi bankası" />}
                {SHOW_TEST_INBOX && pcan(PP.admin) && <Item to="/yonetim/test-gelen-kutusu" icon={<MessageSquareText aria-hidden="true" />} label="Test gelen kutusu" />}
              </Group>
            ) : (
              <>
                {me.can_see_portfolio && me.sites.length > 1 && (
                  <Group label="Genel" collapsible={false}>
                    <Item to="/" end icon={<BarChart3 aria-hidden="true" />} label="Portföy" />
                  </Group>
                )}
                {siteCtx && <SiteNav ctx={siteCtx} />}
                {siteCtx && (
                  <Group label="Önizleme" collapsible={false}>
                    <Item to={`/sakin/${siteCtx.site.slug}`} external icon={<Smartphone aria-hidden="true" />} label="Sakin ekranı" />
                  </Group>
                )}
                {me.sites.length > 1 && (
                  <Group label="Siteler" collapsible={false}>
                    {me.sites.map((s) => (
                      <NavLink
                        key={s.site_id}
                        className="navlink"
                        to={`/s/${s.slug}`}
                        aria-current={siteCtx?.site.id === s.site_id ? "page" : undefined}
                      >
                        <Building2 aria-hidden="true" /> <span>{s.name}</span>
                        <SiteUnread count={unreadBySite.get(s.site_id) ?? 0} />
                      </NavLink>
                    ))}
                  </Group>
                )}
              </>
            )}
          </nav>

          <div className="userbox">
            <span className="userbox__avatar" aria-hidden="true">
              {initials(me.full_name)}
            </span>
            {/* Ad alanı profile gider (oturumlar, güvenlik olayları, bildirim tercihleri) */}
            <Link to="/profil" className="userbox__link" title={`${me.full_name} — profil`}>
              <span className="userbox__name">{me.full_name}</span>
              <span className="userbox__role" title={roleTitle}>{platform ? (PLATFORM_ROLE[me.platform_role ?? "admin"] ?? "Platform ekibi") : (siteRole ?? "—")}</span>
              {roleTitle && <span className="visually-hidden">{roleTitle}</span>}
              <span className="visually-hidden">Profil</span>
            </Link>
            <button className="btn btn--ghost btn--sm" type="button" onClick={logout}>
              Çıkış
            </button>
          </div>
        </aside>

        {navOpen && <button className="nav-scrim" type="button" aria-label="Menüyü kapat" onClick={() => setNavOpen(false)} />}

        <div className="main">
          <header className="topbar">
            <button
              ref={menuBtn}
              className="btn btn--ghost btn--icon topbar__menu"
              type="button"
              aria-label="Menüyü aç" title="Menüyü aç"
              aria-controls="ana-menu"
              aria-expanded={navOpen}
              onClick={() => setNavOpen((v) => !v)}
            >
              <Menu aria-hidden="true" />
            </button>
            <span className="topbar__title">{title ?? siteCtx?.site.name ?? (platform ? "Platform" : "SiteYönetimi")}</span>
            <div className="topbar__spacer" />
            <QuickSearch />
            {platform && <span className="badge badge--info">Platform</span>}
            {siteCtx && <NotificationBell to={`/s/${siteCtx.site.slug}/bildirimler`} />}
            {/* Dar ekranda kenar çubuğu gizli: profile giden avatar üst çubukta da durur */}
            <Link to="/profil" className="topbar__user" title={`${me.full_name} — profil`}>
              <Avatar name={me.full_name} />
              <span className="visually-hidden">Profil</span>
            </Link>
          </header>
          <main id="main" className="page" tabIndex={-1}>
            {siteCtx && <SupportSessionBanner />}
            {siteCtx && <InactiveSiteBanner site={siteCtx.site} />}
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
