import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryClientInstance } from "@/lib/query-client";
import { BrowserRouter as Router, Route, Routes, Navigate, useParams, useLocation } from "react-router-dom";
import { Suspense } from "react";
import { lazyRetry } from "@/lib/lazy-retry";
import { churchUnitTabs } from "@/lib/church-unit-tabs";
import PageUrlTags from "@/components/PageUrlTags";
import { useUnitMembership } from "@/hooks/useUnitMembership";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { TenantProvider } from "@/contexts/TenantContext";
import TenantThemeProvider from "@/components/tenants/TenantThemeProvider";
import { DeleteConfirmProvider } from "@/components/shared/DeleteConfirmProvider";
import { ConfirmProvider } from "@/components/shared/ConfirmProvider";
import { useTenant } from "@/contexts/TenantContext";
import LandingPage from "@/pages/LandingPage";
import Layout from "@/components/AppLayout";
import Auth from "@/pages/Auth";
import PageViewTracker from "@/hooks/usePageViewTracker";

// Lazy-loaded pages - keeps initial bundle small
const Dashboard = lazyRetry(() => import("@/pages/Dashboard"));
const Members = lazyRetry(() => import("@/pages/Members"));
const Events = lazyRetry(() => import("@/pages/Events"));
const Attendance = lazyRetry(() => import("@/pages/Attendance"));
const Followups = lazyRetry(() => import("@/pages/Followups"));
const PastoralCare = lazyRetry(() => import("@/pages/PastoralCare"));
const Communications = lazyRetry(() => import("@/pages/Communications"));
const Transportation = lazyRetry(() => import("@/pages/Transportation"));
const Analytics = lazyRetry(() => import("@/pages/Analytics"));
const WSFManagement = lazyRetry(() => import("@/pages/WSFManagement"));
const UserManagement = lazyRetry(() => import("@/pages/UserManagement"));
const SystemLogs = lazyRetry(() => import("@/pages/SystemLogs"));
const TrainingReports = lazyRetry(() => import("@/pages/TrainingReports"));
const ExamManagement = lazyRetry(() => import("@/pages/ExamManagement"));
const ChurchAttendance = lazyRetry(() => import("@/pages/ChurchAttendance"));
const Settings = lazyRetry(() => import("@/pages/Settings"));
const ResetPassword = lazyRetry(() => import("@/pages/ResetPassword"));
const MyProfile = lazyRetry(() => import("@/pages/MyProfile"));
const PublicPastoralBooking = lazyRetry(() => import("@/pages/PublicPastoralBooking"));
const PublicRegistration = lazyRetry(() => import("@/pages/PublicRegistration"));
const PublicWoFBIRegistration = lazyRetry(() => import("@/pages/PublicWoFBIRegistration"));
const WoFBICheckin = lazyRetry(() => import("@/pages/WoFBICheckin"));
const Onboard = lazyRetry(() => import("@/pages/Onboard"));
const TenantAdmin = lazyRetry(() => import("@/pages/TenantAdmin"));
const Presentation = lazyRetry(() => import("@/pages/Presentation"));
const SermonNotes = lazyRetry(() => import("@/pages/SermonNotes"));
const PersonalNotes = lazyRetry(() => import("@/pages/PersonalNotes"));
const PersonalNotesSignup = lazyRetry(() => import("@/pages/PersonalNotesSignup"));
const Trivia = lazyRetry(() => import("@/pages/Trivia"));

const Testimony = lazyRetry(() => import("@/pages/Testimony"));
const Unsubscribe = lazyRetry(() => import("@/pages/Unsubscribe"));
const Trust = lazyRetry(() => import("@/pages/Trust"));
const SmallChurchSoftware = lazyRetry(() => import("@/pages/SmallChurchSoftware"));
const UnitTasks = lazyRetry(() => import("@/pages/UnitTasks"));
const Reports = lazyRetry(() => import("@/pages/Reports"));
const SmsUsageReport = lazyRetry(() => import("@/pages/SmsUsageReport"));
const CallUsageReport = lazyRetry(() => import("@/pages/CallUsageReport"));
const CertificatesReport = lazyRetry(() => import("@/pages/CertificatesReport"));
const CertificateApprovals = lazyRetry(() => import("@/pages/CertificateApprovals"));
const ChildrenChurch = lazyRetry(() => import("@/pages/ChildrenChurch"));
const MyFamily = lazyRetry(() => import("@/pages/MyFamily"));
const Inventory = lazyRetry(() => import("@/pages/Inventory"));
const ChurchUnit = lazyRetry(() => import("@/pages/ChurchUnit"));
const AcceptInvite = lazyRetry(() => import("@/pages/AcceptInvite"));
const AuthExamCallback = lazyRetry(() => import("@/pages/AuthExamCallback"));
const MyData = lazyRetry(() => import("@/pages/MyData"));
const Privacy = lazyRetry(() => import("@/pages/Privacy"));
const TeensCheckin = lazyRetry(() => import("@/pages/TeensCheckin"));
const TeensCheckinLanding = lazyRetry(() => import("@/pages/TeensCheckinLanding"));
const PreteensCheckin = lazyRetry(() => import("@/pages/PreteensCheckin"));
const PreteensCheckinLanding = lazyRetry(() => import("@/pages/PreteensCheckinLanding"));
const WoFBICheckinLanding = lazyRetry(() => import("@/pages/WoFBICheckinLanding"));
import CookieConsentBanner from "@/components/gdpr/CookieConsentBanner";
import MFASetupDialog from "@/components/gdpr/MFASetupDialog";
import MfaChallengeGate from "@/components/security/MfaChallengeGate";


function PageFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading, mfaRequired } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }
  const authPath = tenantSlug ? `/t/${tenantSlug}/auth` : "/auth";
  if (!user) return <Navigate to={authPath} replace />;
  if (mfaRequired) return <MfaChallengeGate />;
  return children;
}


function AdminRoute({ children }) {
  const { isAdmin, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  if (!isAdmin) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function ReportsRoute({ children }) {
  const { isAdmin, isReportsOfficer, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  if (!isAdmin && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function SuperAdminRoute({ children }) {
  const { roles, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  if (!roles.includes("super_admin")) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function WSFRoute({ children }) {
  const { isAdmin, isWSFLeader, isReportsOfficer, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  if (!isAdmin && !isWSFLeader && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function LeaderRoute({ children }) {
  const { isAdmin, isUnitLeader, isReportsOfficer, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  if (!isAdmin && !isUnitLeader && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function FollowupRoute({ children }) {
  const { isAdmin, isUnitLeader, isReportsOfficer, loading } = useAuth();
  const { tenantSlug } = useParams();
  const { isMemberOfUnit: isFollowupMember, isLoading: memberLoading } = useUnitMembership("Follow-up");
  if (loading || memberLoading) return null;
  if (!isAdmin && !isUnitLeader && !isFollowupMember && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function TrainingRoute({ children }) {
  const { isAdmin, isUnitLeader, isReportsOfficer, roles, loading } = useAuth();
  const { tenantSlug } = useParams();
  if (loading) return null;
  const isSuperAdmin = roles.includes("super_admin");
  if (!isAdmin && !isSuperAdmin && !isUnitLeader && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function TrainingReportRoute({ children }) {
  const { isAdmin, isUnitLeader, isReportsOfficer, roles, loading } = useAuth();
  const { tenantSlug } = useParams();
  const { isMemberOfUnit: isTrainingRepMember, isLoading: memberLoading } = useUnitMembership("Training Rep");
  if (loading || memberLoading) return null;
  const isSuperAdmin = roles.includes("super_admin");
  if (!isAdmin && !isSuperAdmin && !isUnitLeader && !isTrainingRepMember && !isReportsOfficer) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function CertificateApprovalsRoute({ children }) {
  const { isAdmin, loading, user } = useAuth();
  const { tenantSlug } = useParams();
  const { tenantId } = useTenant();
  const { data: isTrainingRepLeader = false, isLoading: leaderLoading } = useQuery({
    queryKey: ["is-training-rep-leader", user?.id, tenantId],
    enabled: !!user?.id && !!tenantId,
    queryFn: async () => {
      const { data } = await supabase.rpc("is_training_rep_leader", { _user_id: user.id, _tenant_id: tenantId });
      return !!data;
    },
  });
  if (loading || leaderLoading) return null;
  if (!isAdmin && !isTrainingRepLeader) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

function FeatureGate({ path, children }) {
  const { roles, loading } = useAuth();
  const { tenantSlug } = useParams();
  const { currentTenant } = useTenant();
  const disabledFeatures = currentTenant?.settings?.disabled_features || [];
  if (loading) return null;
  const isSuperAdmin = roles.includes("super_admin");
  if (!isSuperAdmin && disabledFeatures.includes(path)) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

/** Church Unit holds two features; it stays open while either one is switched on. */
function ChurchUnitGate({ children }) {
  const { roles, loading } = useAuth();
  const { tenantSlug } = useParams();
  const { currentTenant } = useTenant();
  if (loading) return null;
  const tabs = churchUnitTabs(currentTenant?.settings?.disabled_features, roles.includes("super_admin"));
  if (tabs.length === 0) return <Navigate to={tenantSlug ? `/t/${tenantSlug}` : "/"} replace />;
  return children;
}

/** Shared set of authenticated app routes - used both at root and under /t/:tenantSlug */
function AppPages() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/my-profile" element={<MyProfile />} />
        <Route path="/my-data" element={<ProtectedRoute><MyData /></ProtectedRoute>} />
        <Route path="/members" element={<FeatureGate path="/members"><Members /></FeatureGate>} />
        <Route path="/events" element={<FeatureGate path="/events"><Events /></FeatureGate>} />
        <Route path="/attendance" element={<Navigate to="/church-unit?tab=attendance" replace />} />
        <Route path="/church-unit" element={<ChurchUnitGate><ProtectedRoute><ChurchUnit /></ProtectedRoute></ChurchUnitGate>} />
        <Route path="/followups" element={<FeatureGate path="/followups"><FollowupRoute><Followups /></FollowupRoute></FeatureGate>} />
        <Route path="/pastoral-care" element={<FeatureGate path="/pastoral-care"><PastoralCare /></FeatureGate>} />
        <Route path="/communications" element={<FeatureGate path="/communications"><Communications /></FeatureGate>} />
        <Route path="/transportation" element={<FeatureGate path="/transportation"><Transportation /></FeatureGate>} />
        <Route path="/children-church" element={<FeatureGate path="/children-church"><ProtectedRoute><ChildrenChurch /></ProtectedRoute></FeatureGate>} />
        <Route path="/my-family" element={<FeatureGate path="/my-family"><ProtectedRoute><MyFamily /></ProtectedRoute></FeatureGate>} />
        <Route path="/teens-attendance" element={<Navigate to="/children-church?tab=teens" replace />} />
        <Route path="/preteens-attendance" element={<Navigate to="/children-church?tab=preteens" replace />} />
        <Route path="/analytics" element={<FeatureGate path="/analytics"><ReportsRoute><Analytics /></ReportsRoute></FeatureGate>} />
        <Route path="/training-reports" element={<FeatureGate path="/training-reports"><TrainingReportRoute><TrainingReports /></TrainingReportRoute></FeatureGate>} />
        <Route path="/exam-management" element={<FeatureGate path="/exam-management"><ProtectedRoute><ExamManagement /></ProtectedRoute></FeatureGate>} />
        <Route path="/church-attendance" element={<FeatureGate path="/church-attendance"><TrainingRoute><ChurchAttendance /></TrainingRoute></FeatureGate>} />
        <Route path="/wsf" element={<FeatureGate path="/wsf"><WSFRoute><WSFManagement /></WSFRoute></FeatureGate>} />
        <Route path="/user-management" element={<AdminRoute><UserManagement /></AdminRoute>} />
        <Route path="/sermon-notes" element={<FeatureGate path="/sermon-notes"><SermonNotes /></FeatureGate>} />
        <Route path="/testimony" element={<FeatureGate path="/testimony"><Testimony /></FeatureGate>} />
        <Route path="/trivia" element={<FeatureGate path="/trivia"><ProtectedRoute><Trivia /></ProtectedRoute></FeatureGate>} />
        <Route path="/unit-tasks" element={<Navigate to="/church-unit?tab=tasks" replace />} />
        <Route path="/inventory" element={<FeatureGate path="/inventory"><ProtectedRoute><Inventory /></ProtectedRoute></FeatureGate>} />
        <Route path="/reports" element={<FeatureGate path="/reports"><ReportsRoute><Reports /></ReportsRoute></FeatureGate>} />
        <Route path="/reports/sms" element={<FeatureGate path="/reports"><FeatureGate path="/sms"><ReportsRoute><SmsUsageReport /></ReportsRoute></FeatureGate></FeatureGate>} />
        <Route path="/reports/calls" element={<FeatureGate path="/reports"><FeatureGate path="/phone-call"><ReportsRoute><CallUsageReport /></ReportsRoute></FeatureGate></FeatureGate>} />
        <Route path="/certificates-report" element={<FeatureGate path="/certificates"><CertificateApprovalsRoute><CertificatesReport /></CertificateApprovalsRoute></FeatureGate>} />
        <Route path="/certificate-approvals" element={<FeatureGate path="/certificates"><CertificateApprovalsRoute><CertificateApprovals /></CertificateApprovalsRoute></FeatureGate>} />
        <Route path="/settings" element={<AdminRoute><Settings /></AdminRoute>} />
        <Route path="/system-logs" element={<AdminRoute><SystemLogs /></AdminRoute>} />
        <Route path="/tenant-admin" element={<SuperAdminRoute><TenantAdmin /></SuperAdminRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

/** Accounts with no church only have Personal Sermon Notes, so send them there. */
function ChurchOnly({ children }) {
  const { dataLoaded, dataError, tenantMemberships, roles } = useAuth();
  const noChurch = dataLoaded && !dataError && (tenantMemberships || []).length === 0 && !(roles || []).includes("super_admin");
  if (noChurch) return <Navigate to="/my-notes" replace />;
  return children;
}

function AuthRoutes() {
  return (
    <Routes>
      {/* Tenant-prefixed authenticated routes */}
      <Route
        path="/t/:tenantSlug/*"
        element={
          <ProtectedRoute>
            <TenantProvider>
              <TenantThemeProvider>
                <Layout>
                  <AppPages />
                </Layout>
              </TenantThemeProvider>
            </TenantProvider>
          </ProtectedRoute>
        }
      />
      {/* Default authenticated routes (no tenant prefix) */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <ChurchOnly>
            <TenantProvider>
              <TenantThemeProvider>
                <Layout>
                  <AppPages />
                </Layout>
              </TenantThemeProvider>
            </TenantProvider>
            </ChurchOnly>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

/** Redirects bare public routes to their default-tenant-prefixed equivalents */
function DefaultTenantRedirect({ to }) {
  const DEFAULT_SLUG = "wci-cardiff";
  return <Navigate to={`/t/${DEFAULT_SLUG}/${to}`} replace />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public landing page */}
        <Route path="/" element={<LandingPage />} />

        {/* Bare public routes → redirect to default tenant */}
        <Route path="/register" element={<DefaultTenantRedirect to="register" />} />
        <Route path="/bible-school-register" element={<DefaultTenantRedirect to="bible-school-register" />} />
        <Route path="/auth" element={<Auth />} />

        {/* Personal Sermon Notes for people who are not in a church */}
        <Route path="/notes" element={<PersonalNotesSignup />} />
        <Route path="/my-notes" element={<ProtectedRoute><TenantProvider><PersonalNotes /></TenantProvider></ProtectedRoute>} />

        {/* Tenant-independent public routes */}
        <Route path="/presentation" element={<Presentation />} />
        <Route path="/onboard" element={<Onboard />} />
        <Route path="/unsubscribe" element={<Unsubscribe />} />
        <Route path="/trust" element={<Trust />} />
        <Route path="/church-management-software-for-small-churches" element={<SmallChurchSoftware />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/t/:tenantSlug/privacy" element={<Privacy />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/auth/exam-callback" element={<AuthExamCallback />} />

        {/* Tenant-prefixed public routes */}
        <Route path="/t/:tenantSlug/auth" element={<Auth />} />
        <Route path="/t/:tenantSlug/book-appointment" element={<PublicPastoralBooking />} />
        <Route path="/t/:tenantSlug/register" element={<PublicRegistration />} />
        <Route path="/t/:tenantSlug/bible-school-register" element={<PublicWoFBIRegistration />} />
        <Route path="/wofbi/checkin/:token" element={<WoFBICheckin />} />
        <Route path="/t/:tenantSlug/wofbi/checkin/:token" element={<WoFBICheckin />} />
        <Route path="/t/:tenantSlug/wofbi/checkin" element={<WoFBICheckinLanding />} />
        <Route path="/teens/checkin/:token" element={<TeensCheckin />} />
        <Route path="/t/:tenantSlug/teens/checkin/:token" element={<TeensCheckin />} />
        <Route path="/t/:tenantSlug/teens/checkin" element={<TeensCheckinLanding />} />
        <Route path="/preteens/checkin/:token" element={<PreteensCheckin />} />
        <Route path="/t/:tenantSlug/preteens/checkin/:token" element={<PreteensCheckin />} />
        <Route path="/t/:tenantSlug/preteens/checkin" element={<PreteensCheckinLanding />} />

        {/* Public reset-password routes */}
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/t/:tenantSlug/reset-password" element={<ResetPassword />} />

        {/* Authenticated routes - current paths */}
        <Route path="/*" element={<AuthRoutes />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClientInstance}>
      <Router>
        <AuthProvider>
          <DeleteConfirmProvider>
            <ConfirmProvider>
              <PageViewTracker />
              <PageUrlTags />
              <AppRoutes />
              <MFASetupDialog />
              <CookieConsentBanner />
            </ConfirmProvider>
          </DeleteConfirmProvider>
        </AuthProvider>
      </Router>
      <Toaster />
      <SonnerToaster />
    </QueryClientProvider>
  );
}

export default App;
