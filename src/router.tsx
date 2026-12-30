import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, Outlet } from "react-router";
import { ToastProvider } from "./components/toast";
import { Loading, NotFound } from "./components/ui";
import { PP } from "./site/platformAccess";
import { PlatformLayout, RequireAuth, RequirePlatform, RequireScreen, RootIndex, SiteLayout } from "./layouts/guards";
import { AppShell } from "./layouts/AppShell";
import { ResidentLayout } from "./layouts/ResidentLayout";
import { ChangePasswordPage } from "./pages/auth/ChangePasswordPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { InviteAcceptPage } from "./pages/auth/InviteAcceptPage";
import { AccountInvitePage, MfaRequiredPage, PasswordResetPage } from "./pages/auth/AccountPages";
import { VendorQuotePage } from "./pages/auth/VendorQuotePage";
import { ConsentPage } from "./pages/auth/ConsentPage";
import { PrivacyNoticePage, PublicRegistrationPage } from "./pages/auth/PublicRegistrationPage";
import { NoAccessPage, NotFoundPage } from "./pages/auth/StatusPages";
import { SiteIndex } from "./site/SiteIndex";

// Ekranlar açıldıkça yüklenir: sakin telefonda yönetim panelinin kodunu indirmez.
// Adresler frontend docs/01-ekranlar.md ile aynı.

type Mod = Record<string, ComponentType>;
const page = (load: () => Promise<unknown>, name: string): LazyExoticComponent<ComponentType> =>
  lazy(() => load().then((m) => ({ default: (m as Mod)[name]! })));

const site = () => import("./pages/site");
const resident = () => import("./pages/resident/ResidentPages");
const platform = () => import("./pages/platform/PlatformPages");
const platformCustomers = () => import("./pages/platform/PlatformCustomerPages");
const platformTeam = () => import("./pages/platform/PlatformTeamPage");
const platformSupport = () => import("./pages/platform/PlatformSupportPages");

function L({ c: C }: { c: LazyExoticComponent<ComponentType> }) {
  return (
    <Suspense fallback={<Loading />}>
      <C />
    </Suspense>
  );
}

const siteScreens: [string, string][] = [
  ["daireler", "UnitsPage"],
  ["daireler/tablo", "UnitTablePage"],
  ["daireler/:unitId", "UnitDetailPage"],
  ["daireler/:unitId/tahsilat", "UnitPaymentPage"],
  ["borclular", "DebtorsPage"],
  ["cari/:accountId", "LedgerPage"],
  ["tahsilat", "PaymentsPage"],
  ["tahsilat/toplu", "BulkPaymentPage"],
  ["banka-aktarim", "BankImportPage"],
  ["tahakkuk", "ChargesPage"],
  ["isletme-projesi", "BudgetPage"],
  ["giderler", "ExpensesPage"],
  ["giderler/yeni", "NewExpensePage"],
  ["giderler/tekrarlanan", "RecurringExpensesPage"],
  ["kasa", "CashPage"],
  ["kasa/:accountId", "CashStatementPage"],
  ["raporlar", "ReportsPage"],
  ["seffaflik-raporu", "TransparencyPage"],
  ["iceri-aktar", "ImportPage"],
  ["talepler", "RequestsPage"],
  ["talepler/pano", "RequestBoardPage"],
  ["talepler/:requestId", "RequestDetailPage"],
  ["makbuz/:paymentId", "ReceiptPage"],
  ["belge/borcsuzluk/:certificateId", "ClearanceCertificatePage"],
  ["belge/ihtar/:accountId", "DunningLetterPage"],
  ["belge/hazirun", "AttendanceListPage"],
  ["duyurular", "AnnouncementsPage"],
  ["guvenlik", "SecurityPage"],
  ["moduller", "ModulesPage"],
  ["denetim", "AuditPage"],
  ["kullanicilar", "MembersPage"],
  ["roller", "RolesPage"],
  ["kayit-basvurulari", "RegistrationsPage"],
  ["toplantilar", "MeetingsPage"],
  ["toplantilar/:meetingId", "MeetingDetailPage"],
  ["anketler", "PollsPage"],
  ["sozlesmeler", "ContractsPage"],
  ["demirbas", "InventoryPage"],
  ["personel", "StaffPage"],
  ["bildirimler", "SiteNotificationsPage"],
  ["onaylar", "ApprovalsPage"],
  ["onaylar/:requestId", "ApprovalDetailPage"],
  ["onay-kurallari", "ApprovalRulesPage"],
  // Yapı, Kişiler ve Kayıt paketi (servis istekleri 19–26)
  ["yapi", "YapiPage"],
  ["kisiler", "PeoplePage"],
  ["kisiler/:personId", "PersonDetailPage"],
  ["araclar", "VehiclesPage"],
  ["kayit-afisi", "QrPosterPage"],
  ["ayarlar/ozel-alanlar", "CustomFieldsPage"],
  ["kurulum", "SetupPage"],
  // Finans paketi (servis istekleri 27–34)
  ["donem-kapanisi", "FiscalPeriodsPage"],
  ["odeme-planlari", "PaymentPlansPage"],
  ["ek-ucretler", "AdHocChargesPage"],
  ["muhasebe-aktarimi", "AccountingExportPage"],
  ["ayarlar/finans", "FinanceSettingsPage"],
  // Finans motoru (P03b: aidat kuralları K23)
  ["aidat-kurallari", "BillingRulesPage"],
  // İnsan kaynakları paketi (servis istekleri 35–39)
  ["vardiya", "ShiftPlanPage"],
  ["izinler", "LeavePage"],
  ["puantaj", "TimesheetPage"],
  ["vardiyam", "MyShiftPage"],
  // Güvenlik ve devriye paketi (servis istekleri 40–46)
  ["ayarlar/guvenlik", "SecuritySettingsPage"],
  ["devriye", "PatrolAdminPage"],
  // Hizmetler paketi (servis istekleri 47–52)
  ["talepler/ayarlar", "RequestSettingsPage"],
  ["talepler/ana-olaylar", "OutagesPage"],
  ["tadilat-tasinma", "PermitsPage"],
  // Operasyon paketi (servis istekleri 53-58)
  ["anahtarlar", "KeysPage"],
  ["denetimler", "InspectionsPage"],
  ["sigorta", "InsurancePage"],
  ["sayaclar", "MetersPage"],
  ["gorevler", "TasksPage"],
  // Teknik varlık, yasal muayene ve periyodik bakım (HIZ-06/07, K28)
  ["teknik-varliklar", "TechnicalAssetsPage"],
  ["teknik-varliklar/:assetId", "TechnicalAssetDetailPage"],
  // Rezervasyon paketi (servis istekleri 59-61)
  ["rezervasyon", "ReservationsPage"],
  ["rezervasyon/alanlar", "ReservationAreasPage"],
  // Satın alma paketi (servis istekleri 62-67)
  ["satin-alma", "PurchasePage"],
  ["satin-alma/siparis/:poId", "PurchaseOrderPage"],
  ["satin-alma/:prId", "PurchaseRequestPage"],
  ["tedarikciler", "VendorsPage"],
  // Sözleşme performansı (servis istekleri 68-70)
  ["sozlesmeler/:contractId", "ContractDetailPage"],
  // İletişim ve acil durum (servis istekleri 71-74)
  ["duyurular/:annId/okuma-raporu", "ReadReportPage"],
  ["bildirim-sablonlari", "NotificationTemplatesPage"],
  ["acil-durum", "EmergencyPage"],
  // Genel kurul (servis istekleri 75-77)
  ["toplantilar/:meetingId/genel-kurul", "GeneralAssemblyPage"],
  ["karar-defteri", "DecisionBookPage"],
  // Raporlar, belgeler ve KVKK (servis istekleri 78-81)
  ["dokumanlar", "DocumentsPage"],
  ["rapor-katalogu", "ReportCatalogPage"],
  ["sms-hesabi", "SmsAccountPage"],
  ["kvkk", "PrivacyPage"],
  ["denetim-paketi", "AuditPackagesPage"],
  // Platform destek (servis istekleri 82-84)
  ["destek", "SupportPage"],
  ["yardim", "HelpCenterPage"],
];

const Dashboard = page(site, "DashboardPage");
const Portfolio = page(() => import("./pages/PortfolioPage"), "PortfolioPage");
const Profile = page(() => import("./pages/ProfilePage"), "ProfilePage");

export const router = createBrowserRouter([
  {
    element: (
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    ),
    children: [
      { path: "/giris", element: <LoginPage /> },
      // Oturumsuz: sakinin kendini kaydetmesi (servis isteği 13) ve aydınlatma metni.
      { path: "/kayit/:code", element: <PublicRegistrationPage /> },
      { path: "/davet/:token", element: <InviteAcceptPage /> },
      { path: "/hesap-davet/:token", element: <AccountInvitePage /> },
      { path: "/parola-sifirla", element: <PasswordResetPage /> },
      { path: "/teklif/:token", element: <VendorQuotePage /> },
      { path: "/aydinlatma", element: <PrivacyNoticePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: "/", element: <RootIndex portfolio={<L c={Portfolio} />} /> },
          { path: "/parola-degistir", element: <ChangePasswordPage /> },
          { path: "/aydinlatma-onayi", element: <ConsentPage /> },
          { path: "/iki-adimli-dogrulama", element: <MfaRequiredPage /> },
          { path: "/profil", element: <AppShell title="Profil"><L c={Profile} /></AppShell> },
          { path: "/yetkisiz", element: <NoAccessPage /> },
          {
            path: "/s/:slug",
            element: <SiteLayout />,
            children: [
              { index: true, element: <SiteIndex dashboard={<L c={Dashboard} />} /> },
              ...siteScreens.map(([path, name]) => ({ path, element: <RequireScreen path={path}><L c={page(site, name)} /></RequireScreen> })),
              { path: "*", element: <NotFound /> },
            ],
          },
          {
            path: "/yonetim",
            element: <PlatformLayout />,
            children: [
              { index: true, element: <L c={page(platform, "PlatformOverviewPage")} /> },
              { path: "musteri-ekle", element: <RequirePlatform permission={PP.customersManage}><L c={page(platform, "NewCustomerPage")} /></RequirePlatform> },
              { path: "site-ac", element: <RequirePlatform permission={PP.customersManage}><L c={page(platform, "NewSitePage")} /></RequirePlatform> },
              { path: "endeksler", element: <RequirePlatform permission={PP.indexValues}><L c={page(platform, "IndexValuesPage")} /></RequirePlatform> },
              { path: "test-gelen-kutusu", element: <RequirePlatform permission={PP.admin}><L c={page(platform, "TestInboxPage")} /></RequirePlatform> },
              { path: "destek", element: <RequirePlatform permission={PP.tickets}><L c={page(platformSupport, "PlatformSupportPage")} /></RequirePlatform> },
              { path: "bilgi-bankasi", element: <RequirePlatform permission={PP.knowledge}><L c={page(platformSupport, "KnowledgeAdminPage")} /></RequirePlatform> },
              { path: "musteriler/:customerId", element: <RequirePlatform permission={PP.customersRead}><L c={page(platformCustomers, "CustomerDetailPage")} /></RequirePlatform> },
              { path: "musteri-takibi", element: <RequirePlatform permission={PP.customersRead}><L c={page(platformCustomers, "CustomerFollowUpPage")} /></RequirePlatform> },
              { path: "ekip", element: <RequirePlatform permission={PP.users}><L c={page(platformTeam, "PlatformTeamPage")} /></RequirePlatform> },
            ],
          },
          {
            path: "/sakin/:slug",
            element: <ResidentLayout />,
            children: [
              { index: true, element: <L c={page(resident, "ResidentHomePage")} /> },
              { path: "borcum", element: <L c={page(resident, "ResidentStatementPage")} /> },
              { path: "duyurular", element: <L c={page(resident, "ResidentAnnouncementsPage")} /> },
              { path: "duyurular/:annId", element: <L c={page(resident, "ResidentAnnouncementPage")} /> },
              { path: "taleplerim", element: <L c={page(resident, "ResidentRequestsPage")} /> },
              { path: "seffaflik", element: <L c={page(resident, "ResidentTransparencyPage")} /> },
              { path: "seffaflik/:reportId", element: <L c={page(resident, "ResidentTransparencyReportPage")} /> },
              { path: "giderler", element: <L c={page(resident, "ResidentTransparencyPage")} /> },
              { path: "bildirimler", element: <L c={page(resident, "ResidentNotificationsPage")} /> },
              { path: "profil", element: <L c={page(resident, "ResidentProfilePage")} /> },
              { path: "hane", element: <L c={page(resident, "ResidentHouseholdPage")} /> },
              { path: "araclar", element: <L c={page(resident, "ResidentVehiclesPage")} /> },
              { path: "ziyaretci", element: <L c={page(resident, "ResidentVisitorsPage")} /> },
              { path: "tadilat", element: <L c={page(resident, "ResidentPermitsPage")} /> },
              { path: "emanet", element: <L c={page(resident, "ResidentKeysMetersPage")} /> },
              { path: "rezervasyon", element: <L c={page(resident, "ResidentReservationPage")} /> },
              { path: "acil-durum", element: <L c={page(resident, "ResidentEmergencyPage")} /> },
              { path: "belgeler", element: <L c={page(resident, "ResidentDocumentsPage")} /> },
              { path: "kvkk", element: <L c={page(resident, "ResidentPrivacyPage")} /> },
              { path: "sss", element: <L c={page(resident, "ResidentHelpPage")} /> },
              { path: "*", element: <NotFound /> },
            ],
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
