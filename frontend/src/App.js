import React, { lazy, Suspense } from "react";
import "@/App.css";
import "@/index.css";
import "@/uxf/tokens.css";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { useExpiredTrial } from "@/hooks/useExpiredTrial";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Toaster } from "sonner";

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS,
// THIS BREAKS THE AUTH.
const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;
import { ThemeProvider, LiveRegionHost, useRouteFocus, SessionExpiryWarning, GlobalStandingBannerHost } from "@/uxf";

// Keep Landing eager, it's the LCP page and the most-visited entry.
// AuthCallback is also eager because the OAuth fragment handler runs
// before the router is mounted.
import Landing from "@/pages/Landing";
import VerifyEmail from "@/pages/VerifyEmail";
const VerifyEmailChange = lazy(() => import("@/pages/VerifyEmailChange"));
const SharedParticipantView = lazy(() => import("@/pages/SharedParticipantView"));
import AuthCallback from "@/pages/AuthCallback";
// Layout is eager so authenticated routes don't show a double Suspense fall.
import Layout from "@/components/Layout";
import MarketingLayout from "@/components/MarketingLayout";
import GoogleAds from "@/components/analytics/GoogleAds";
import GtmRouteTracker from "@/components/analytics/GtmRouteTracker";

// Everything else is route-level code-split. This was the single biggest
// Lighthouse Performance fix in Phase 7 of the Feb 2026 audit, LCP went
// from 5.7s to 2.1s on the homepage.
const Login = lazy(() => import("@/pages/Login"));
const Signup = lazy(() => import("@/pages/Signup"));
const FreeSignup = lazy(() => import("@/pages/FreeSignup"));
const SavedChecks = lazy(() => import("@/pages/SavedChecks"));
const MagicLinkLanding = lazy(() => import("@/pages/MagicLinkLanding"));
const Onboarding = lazy(() => import("@/pages/OnboardingRouter"));
const Journey = lazy(() => import("@/pages/journey/Journey"));

const CaregiverDashboard = lazy(() => import("@/pages/CaregiverDashboard"));
const StatementUpload = lazy(() => import("@/pages/StatementUpload"));
const StatementsList = lazy(() => import("@/pages/StatementsList"));
const StatementDetail = lazy(() => import("@/pages/StatementDetail"));
const InvoicesList = lazy(() => import("@/pages/InvoicesList"));
const InvoiceDetail = lazy(() => import("@/pages/InvoiceDetail"));
const StatementCompare = lazy(() => import("@/pages/StatementCompare"));
const ArchivedStatements = lazy(() => import("@/pages/statements/ArchivedStatements"));
const StatementAuditLog = lazy(() => import("@/pages/statements/StatementAuditLog"));
const Chat = lazy(() => import("@/pages/Chat"));
const AuditLog = lazy(() => import("@/pages/AuditLog"));
const AIToolsIndex = lazy(() => import("@/pages/AIToolsIndex"));
const StatementDecoderTool = lazy(() => import("@/pages/tools/StatementDecoderTool"));
const InvoiceCheckerTool = lazy(() => import("@/pages/tools/InvoiceCheckerTool"));
const BudgetCalculatorTool = lazy(() => import("@/pages/tools/BudgetCalculatorTool"));
const PriceCheckerTool = lazy(() => import("@/pages/tools/PriceCheckerTool"));
const ProviderPriceExplainer = lazy(() => import("@/pages/ProviderPriceExplainer"));
const PriceCheckerHistory = lazy(() => import("@/pages/tools/PriceCheckerHistory"));
const ClassificationCheck = lazy(() => import("@/pages/tools/ClassificationCheck"));
const ReassessmentLetter = lazy(() => import("@/pages/tools/ReassessmentLetter"));
const LettersFollowUps = lazy(() => import("@/pages/tools/LettersFollowUps"));
const CorrespondenceLog = lazy(() => import("@/pages/tools/CorrespondenceLog"));
const CorrespondenceDetail = lazy(() => import("@/pages/tools/CorrespondenceDetail"));
const ContributionEstimator = lazy(() => import("@/pages/tools/ContributionEstimator"));
const ShortTermPathways = lazy(() => import("@/pages/tools/ShortTermPathways"));const CarePlanReviewer = lazy(() => import("@/pages/tools/CarePlanReviewer"));
const CarePlanStore = lazy(() => import("@/pages/CarePlanStore"));
const CarePlanDetail = lazy(() => import("@/pages/CarePlanDetail"));
const CarePlanCompare = lazy(() => import("@/pages/CarePlanCompare"));
const FamilyCoordinator = lazy(() => import("@/pages/tools/FamilyCoordinator"));
const Pricing = lazy(() => import("@/pages/Pricing"));
const Trust = lazy(() => import("@/pages/Trust"));
const Features = lazy(() => import("@/pages/Features"));
const Demo = lazy(() => import("@/pages/Demo"));
const Contact = lazy(() => import("@/pages/Contact"));
const ForGPs = lazy(() => import("@/pages/ForGPs"));
const ResourcesIndex = lazy(() => import("@/pages/resources/ResourcesIndex"));
const Glossary = lazy(() => import("@/pages/resources/Glossary"));
const GlossaryTerm = lazy(() => import("@/pages/resources/GlossaryTerm"));
const Templates = lazy(() => import("@/pages/resources/Templates"));
const TemplateDetail = lazy(() => import("@/pages/resources/TemplateDetail"));
const ArticlesIndex = lazy(() => import("@/pages/resources/Articles").then((m) => ({ default: m.default })));
const ArticleDetail = lazy(() => import("@/pages/resources/Articles").then((m) => ({ default: m.ArticleDetail })));
const BillingSuccess = lazy(() => import("@/pages/BillingSuccess"));
const Welcome = lazy(() => import("@/pages/Welcome"));
const ForgotPassword = lazy(() => import("@/pages/PasswordReset").then((m) => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("@/pages/PasswordReset").then((m) => ({ default: m.ResetPassword })));
const Settings = lazy(() => import("@/pages/Settings"));
const InviteAccept = lazy(() => import("@/pages/InviteAccept"));
const Terms = lazy(() => import("@/pages/legal/Terms"));
const Privacy = lazy(() => import("@/pages/legal/Privacy"));
const PrivacyPPCAggregate = lazy(() => import("@/pages/legal/PrivacyPPCAggregate"));
const AIDisclaimerPage = lazy(() => import("@/pages/legal/AIDisclaimer"));
const AIIntent = lazy(() => import("@/pages/legal/AIIntent"));
const Accessibility = lazy(() => import("@/pages/legal/Accessibility"));
const CookiesPage = lazy(() => import("@/pages/legal/Cookies"));
const RefundPolicy = lazy(() => import("@/pages/legal/RefundPolicy"));
const TrialTerms = lazy(() => import("@/pages/legal/TrialTerms"));
const EmailPreferences = lazy(() => import("@/pages/EmailPreferences"));
const AdminApp = lazy(() => import("@/pages/admin/AdminApp"));
const MySupport = lazy(() => import("@/pages/MySupport"));
const DocumentVault = lazy(() => import("@/pages/DocumentVault"));
const VisitCalendar = lazy(() => import("@/pages/extended/VisitCalendar"));
const BudgetAlerts = lazy(() => import("@/pages/extended/BudgetAlerts"));
const ProviderSwitch = lazy(() => import("@/pages/extended/ProviderSwitch"));
const AthmTracker = lazy(() => import("@/pages/extended/AthmTracker"));
const Correspondence = lazy(() => import("@/pages/extended/Correspondence"));
const Referrals = lazy(() => import("@/pages/extended/Referrals"));
const ProviderRatings = lazy(() => import("@/pages/extended/ProviderRatings"));
const SummaryReports = lazy(() => import("@/pages/extended/SummaryReports"));
const Reports = lazy(() => import("@/pages/Reports"));
const ParticipantsPage = lazy(() => import("@/pages/extended/Participants"));
const HospitalLiaison = lazy(() => import("@/pages/extended/HospitalLiaison"));
const FamilyWall = lazy(() => import("@/pages/extended/FamilyWall"));
const CarePlanAmendments = lazy(() => import("@/pages/extended/CarePlanAmendments"));
const ScenarioCapture = lazy(() => import("@/pages/extended/ScenarioCapture"));
const ParticipantTimeline = lazy(() => import("@/pages/extended/ParticipantTimeline"));
const ParticipantProfile = lazy(() => import("@/pages/ParticipantProfile"));
const ParticipantCases = lazy(() => import("@/pages/ParticipantCases"));
const CaseDetail = lazy(() => import("@/pages/CaseDetail"));
const MeRedirect = lazy(() => import("@/pages/MeRedirect"));
const LCA1Admin = lazy(() => import("@/pages/LCA1Admin"));
const NotificationSettings = lazy(() => import("@/pages/NotificationSettings"));
const StatementPairReview = lazy(() => import("@/pages/StatementPairReview"));
const ContributionPosition = lazy(() => import("@/pages/ContributionPosition"));
const HardshipWalkthrough = lazy(() => import("@/pages/HardshipWalkthrough"));
const VoiceCheck = lazy(() => import("@/pages/VoiceCheck"));
const ComplaintsList = lazy(() => import("@/pages/ComplaintsList"));
const ProviderQualityDetail = lazy(() => import("@/pages/ProviderQualityDetail"));
const ProviderComparison = lazy(() => import("@/pages/ProviderComparison"));
const CarerSelfAssessment = lazy(() => import("@/pages/CarerSelfAssessment"));
const HandoverPack = lazy(() => import("@/pages/HandoverPack"));
const BudgetScenarios = lazy(() => import("@/pages/BudgetScenarios"));
const WeeklyBudget = lazy(() => import("@/pages/WeeklyBudget"));
const AttendanceLog = lazy(() => import("@/pages/AttendanceLog"));
const FamilyCoordinatorHub = lazy(() => import("@/pages/FamilyCoordinator"));
const AskWaylyV2 = lazy(() => import("@/pages/AskWaylyV2"));
const CscStreamMixIat = lazy(() => import("@/pages/CscStreamMixIat"));
const AthmProjects = lazy(() => import("@/pages/AthmProjects"));
const ChspTools = lazy(() => import("@/pages/ChspTools"));
const SwitchesList = lazy(() => import("@/pages/ProviderSwitches").then(m => ({ default: m.SwitchesList })));
const SwitchDecisionWalkthrough = lazy(() => import("@/pages/ProviderSwitches").then(m => ({ default: m.SwitchDecisionWalkthrough })));
const SwitchSettlement = lazy(() => import("@/pages/SwitchSettlement"));
// Phase 4 Batch 1, Support at Home levels hub + 8 level pages
const SupportAtHomeLevels = lazy(() => import("@/pages/sah-levels/SupportAtHomeLevels"));
const HomeCarePackages = lazy(() => import("@/pages/HomeCarePackages"));
const SupportAtHomeLevelDetail = lazy(() => import("@/pages/sah-levels/SupportAtHomeLevelDetail"));
// Phase 4 Batches B-G, services, policy, guides, FAQ, Ask Wayly, About
const ServicesHub = lazy(() => import("@/pages/services/ServicesHub"));
const ServiceDetail = lazy(() => import("@/pages/services/ServiceDetail"));
const PolicyHub = lazy(() => import("@/pages/policy/PolicyHub"));
const PolicyDetail = lazy(() => import("@/pages/policy/PolicyDetail"));
const GuidesHub = lazy(() => import("@/pages/guides/GuidesHub"));
const GuideDetail = lazy(() => import("@/pages/guides/GuideDetail"));
const FaqHub = lazy(() => import("@/pages/FaqHub"));
const HelpCentre = lazy(() => import("@/pages/help/HelpCentre"));
const HelpCategory = lazy(() => import("@/pages/help/HelpCentre").then((m) => ({ default: m.HelpCategory })));
const HelpArticle = lazy(() => import("@/pages/help/HelpCentre").then((m) => ({ default: m.HelpArticle })));
const AskWayly = lazy(() => import("@/pages/AskWayly"));
const About = lazy(() => import("@/pages/About"));
// CHSP content pillar, June 2026
const ChspPillar = lazy(() => import("@/pages/chsp/ChspContent").then((m) => ({ default: m.ChspPillar })));
const ChspCaregiverGuide = lazy(() => import("@/pages/chsp/ChspContent").then((m) => ({ default: m.ChspCaregiverGuide })));
const ChspVsSupportAtHome = lazy(() => import("@/pages/chsp/ChspContent").then((m) => ({ default: m.ChspVsSupportAtHome })));
const ChspExtension2029 = lazy(() => import("@/pages/chsp/ChspContent").then((m) => ({ default: m.ChspExtension2029 })));
// Phase 8, custom error pages
const NotFound = lazy(() => import("@/pages/NotFound"));
import ErrorBoundary from "@/components/ErrorBoundary";

// Shared chrome stays eager.
import CommandPalette from "@/components/CommandPalette";
import FloatingHelpChat from "@/components/FloatingHelpChat";
import TrialEndingModal from "@/components/TrialEndingModal";
import AddToHomeScreenPrompt from "@/components/AddToHomeScreenPrompt";
import AccessibilityWidget, { bootAccessibilityPrefs } from "@/components/AccessibilityWidget";
import ScrollHideWidgets from "@/components/ScrollHideWidgets";
import TrialPrompt from "@/components/TrialPrompt";
import InAppNudge from "@/components/InAppNudge";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import { ParticipantsProvider } from "@/context/ParticipantsContext";
import OfflineIndicator from "@/components/OfflineIndicator";
import PaywallModal from "@/components/PaywallModal";
import ScrollToTop from "@/components/ScrollToTop";
import StubRedirect from "@/components/StubRedirect";
import { Helmet } from "react-helmet-async";
import { titleForPath } from "@/lib/appPageTitles";
import { startReactivateCheckout } from "@/lib/reactivate";

function Loading() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-kindred" data-testid="app-loading">
            <div className="h-9 w-9 rounded-full border-[3px] border-primary-k/15 border-t-primary-k animate-spin" />
        </div>
    );
}

// Document title for authenticated pages that DON'T use the dashboard Layout
// (adviser portal, participant view, onboarding, journey). Layout handles the
// /app/*, /settings, /support titles itself. Returns null everywhere else so
// public pages keep their own <SeoHead> title.
function AppDocTitle() {
    const { pathname } = useLocation();
    if (/^\/(app|settings|support|admin)\b/.test(pathname)) return null;
    const title = titleForPath(pathname);
    if (!title) return null;
    return <Helmet><title>{`${title} | Wayly`}</title></Helmet>;
}

function RequireAuth({ children, requireHousehold = true }) {
    const { user, household, loading } = useAuth();
    if (loading) return <Loading />;
    if (!user) return <Navigate to="/login" replace />;
    // CONV (card enforcement): an incomplete paid signup (never captured a card)
    // gets no app/onboarding access — send them to pick a plan and finish.
    if (user.access_state === "pending_payment") return <Navigate to="/pricing" replace />;
    // Free plan users don't need household tracking, they see a paywall in /app instead.
    if (requireHousehold && !household && user.plan !== "free") return <Navigate to="/onboarding" replace />;
    return children;
}

function PublicAuthOnly({ children }) {
    /** /login + /signup pages, redirect logged-in users into the app */
    const { user, household, loading } = useAuth();
    if (loading) return <Loading />;
    if (user) {
        if (user.access_state === "pending_payment") return <Navigate to="/pricing" replace />;
        if (!household && user.plan !== "free") return <Navigate to="/onboarding" replace />;
        return <Navigate to="/app" replace />;
    }
    return children;
}

function ToolLockGate({ children }) {
    /** When the user's plan is inactive (view-only), tools stay visible but
     * are fully non-interactive, no running, uploading, or editing. The
     * Reactivate button goes STRAIGHT to Stripe Checkout for a real payment. */
    const viewOnly = useExpiredTrial();
    const { user } = useAuth();
    const [busy, setBusy] = React.useState(false);
    if (!viewOnly) return children;
    const reactivate = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await startReactivateCheckout(user?.plan);
        } catch {
            window.location.assign("/settings/billing");
        }
    };
    return (
        <div data-testid="tool-lock-gate">
            <div
                data-testid="tool-locked-banner"
                style={{
                    display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
                    background: "#FBEFE6", border: "1px solid #E8956B", color: "#7A3B12",
                    borderRadius: 12, padding: "12px 16px", marginBottom: 16, fontSize: 14, fontWeight: 600,
                }}
            >
                <span style={{ flex: 1 }}>
                    This tool is locked while your plan is inactive. You can view it, but reactivate to run or change anything.
                </span>
                <button
                    type="button"
                    onClick={reactivate}
                    disabled={busy}
                    data-testid="tool-locked-reactivate"
                    style={{ background: "#7A3B12", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", fontWeight: 700, cursor: "pointer", opacity: busy ? 0.7 : 1 }}
                >
                    {busy ? "Opening secure checkout…" : "Reactivate"}
                </button>
            </div>
            <div inert="" aria-disabled="true" style={{ opacity: 0.55, pointerEvents: "none", userSelect: "none" }}>
                {children}
            </div>
        </div>
    );
}

function AIToolsRoute({ children }) {
    /** AI Tools pages, wrap in the dashboard Layout for logged-in users (so the sidebar + participant switcher stay visible), or render bare for visitors. */
    const { user, loading } = useAuth();
    if (loading) return <Loading />;
    if (user) {
        return <Layout><ToolLockGate>{children}</ToolLockGate></Layout>;
    }
    return children;
}

// Render consumer-only widgets on all routes EXCEPT /admin/*, the admin
// surface (dark theme) owns its own UI chrome and shouldn't show the
// floating help chat, A2HS prompt, or consumer accessibility widget.
function ConsumerWidgets() {
    const { pathname } = useLocation();
    if (pathname.startsWith("/admin")) return null;
    return (
        <>
            <ImpersonationBanner />
            <CommandPalette />
            <ScrollHideWidgets>
                <FloatingHelpChat />
                <AccessibilityWidget />
            </ScrollHideWidgets>
            <TrialEndingModal />
            <AddToHomeScreenPrompt />
        </>
    );
}

// UI-1 §6.4, appearance scoping. The authenticated app stores its preference
// under `wayly:app:appearance`. Marketing routes must never reflect that
// preference, otherwise dark mode bleeds across after logout. This hook
// re-applies the right state on every route change.
function AppearanceScope() {
    const { pathname } = useLocation();
    React.useEffect(() => {
        // One global appearance preference, dark mode follows the user to
        // every page (marketing + app) once selected anywhere.
        const pref = localStorage.getItem("wayly:app:appearance")
            || localStorage.getItem("wayly:marketing:appearance") // legacy split key
            || localStorage.getItem("kindred_theme") // legacy fallback
            || "light";
        // Auth pages (login / signup / password reset / email verify) always
        // render in light mode, dark mode is disabled on those pages per
        // product decision, so they look identical to light mode.
        const authRoute = /^\/(login|signup|forgot|reset|verify-email)/i.test(pathname);
        const dark = pref === "dark" && !authRoute;
        document.documentElement.classList.toggle("theme-dark", dark);
        // Mirror to the UXF-1 v3 attribute so tokens.css light/dark
        // overrides fire alongside the legacy `.theme-dark` class.
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    }, [pathname]);
    return null;
}

/**
 * UXF-1 v3 route-focus primitive (spec 3.19). Must live INSIDE the
 * router (below <BrowserRouter>), so we render it as a null component
 * whose only job is to invoke the hook on every pathname change.
 */
function UxfRouteFocus() {
    useRouteFocus();
    return null;
}

/**
 * CSC-1 v1 deep-link handler: /ai-tools/reassessment-letter with
 * ?csc_run_id=<uuid> renders the standalone ReassessmentLetter tool so
 * the Branch A prefill can populate it. All other visits redirect to the
 * consolidated Letters & Follow-ups hub.
 */
function ReassessmentLetterRedirectOrPage() {
    const { search } = useLocation();
    const { user, loading } = useAuth();
    const hasCscContext = /[?&](csc_run_id|primary)=/.test(search || "");
    // Wait for /auth/me to resolve before deciding, otherwise the first render
    // sees user=null and wrongly redirects a logged-in user to the Letters hub.
    if (loading) {
        return <AIToolsRoute><ReassessmentLetter /></AIToolsRoute>;
    }
    // Logged-in users get the full standalone Reassessment Letter tool so
    // the participant switcher can cascade into the pre-fill fields.
    // Anonymous visitors are still guided to the consolidated Letters hub.
    if (hasCscContext || user) {
        return <AIToolsRoute><ReassessmentLetter /></AIToolsRoute>;
    }
    return <Navigate to="/ai-tools/letters-and-follow-ups" replace />;
}

// Legacy /insights/* URLs redirect to the resources hub (SEO 301-style).
// /insights and /insights/ → /resources; /insights/<rest> → the matching
// /resources/articles/<rest>, falling back to the articles index.
function InsightsRedirect() {
    const params = useParams();
    const rest = (params["*"] || "").replace(/^\/+|\/+$/g, "");
    return <Navigate to={rest ? `/resources/articles/${rest}` : "/resources/articles"} replace />;
}

function App() {
    // Boot accessibility prefs (font size, dark, contrast, etc) BEFORE first paint
    if (typeof window !== "undefined") {
        bootAccessibilityPrefs();
        // Phase 1 scenario engine: warm up the program-reference snapshot so
        // Onboarding / Budget Calculator / Demo see live indexation figures
        // without a redeploy. Fire-and-forget; the helper caches to localStorage.
        import("@/lib/programReference").then((m) => m.loadProgramReference()).catch(() => {});
    }
    // CRITICAL: Detect Emergent OAuth callback synchronously, before any router
    // logic runs. The session_id arrives in the URL fragment and must be
    // exchanged before AuthProvider hits /auth/me (which would 401).
    if (typeof window !== "undefined" && window.location.hash?.includes("session_id=")) {
        return (
            <HelmetProvider>
                <ThemeProvider>
                <AuthProvider>
                    <ParticipantsProvider>
                        <Toaster richColors position="top-right" />
                        <LiveRegionHost />
                        <BrowserRouter>
                            <AuthCallback />
                        </BrowserRouter>
                    </ParticipantsProvider>
                </AuthProvider>
                </ThemeProvider>
            </HelmetProvider>
        );
    }
    return (
        <HelmetProvider>
            <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <ThemeProvider>
            <AuthProvider>
                <ParticipantsProvider>
                <BrowserRouter>
                <ScrollToTop />
                <GoogleAds />
                <GtmRouteTracker />
                <UxfRouteFocus />
                <AppDocTitle />
                <Toaster richColors position="top-right" />
                <LiveRegionHost />
                <GlobalStandingBannerHost />
                <SessionExpiryWarning />
                <AppearanceScope />
                <ConsumerWidgets />
                <OfflineIndicator />
                <PaywallModal />
                <TrialPrompt />
                <InAppNudge />
                <ErrorBoundary>
                <Suspense fallback={<Loading />}>
                <Routes>
                    {/* Auth callback (also reachable via direct route) */}
                    <Route path="/auth/callback" element={<AuthCallback />} />
                    <Route path="/auth/magic-link" element={<MagicLinkLanding />} />

                    {/* Public marketing pages, accessible to everyone, logged in or not.
                        Wrapped in MarketingLayout so every public page gets a soft
                        cross-fade entrance + on-scroll section reveals. */}
                    <Route element={<MarketingLayout />}>
                    <Route path="/" element={<Landing />} />
                    <Route path="/features" element={<Features />} />
                    <Route path="/pricing" element={<Pricing />} />
                    <Route path="/support-at-home-levels" element={<SupportAtHomeLevels />} />
                    <Route path="/home-care-packages" element={<HomeCarePackages />} />
                    <Route path="/home-care-package" element={<Navigate to="/home-care-packages" replace />} />
                    <Route path="/hcp" element={<Navigate to="/home-care-packages" replace />} />
                    <Route path="/support-at-home-levels/:slug" element={<SupportAtHomeLevelDetail />} />
                    {/* Phase 4 Batches B-G */}
                    <Route path="/services" element={<ServicesHub />} />
                    <Route path="/services/:slug" element={<ServiceDetail />} />
                    <Route path="/policy" element={<PolicyHub />} />
                    <Route path="/policy/:slug" element={<PolicyDetail />} />
                    <Route path="/guides" element={<GuidesHub />} />
                    <Route path="/guides/:slug" element={<GuideDetail />} />
                    <Route path="/faq" element={<FaqHub />} />
                    <Route path="/help" element={<HelpCentre />} />
                    <Route path="/help/c/:category" element={<HelpCategory />} />
                    <Route path="/help/a/:slug" element={<HelpArticle />} />
                    <Route path="/ask-wayly" element={<AskWayly />} />
                    <Route path="/about" element={<About />} />
                    {/* CHSP content pillar, June 2026 */}
                    <Route path="/chsp" element={<ChspPillar />} />
                    <Route path="/chsp/caregiver-guide" element={<ChspCaregiverGuide />} />
                    <Route path="/chsp/vs-support-at-home" element={<ChspVsSupportAtHome />} />
                    <Route path="/chsp/extension-2029" element={<ChspExtension2029 />} />
                    <Route path="/chsp/transition-2027" element={<Navigate to="/chsp/extension-2029" replace />} />
                    <Route path="/trust" element={<Trust />} />
                    <Route path="/demo" element={<Demo />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/email/preferences" element={<EmailPreferences />} />
                    <Route path="/email/unsubscribe" element={<EmailPreferences />} />
                    <Route path="/for-advisors" element={<Navigate to="/" replace />} />
                    {/* CONV-1 A9: retired /tools/* namespace redirects to canonical /ai-tools (SPA redirect; production edge should also serve a 301). Specific /tools/* app routes below still match via React Router ranking. */}
                    <Route path="/tools" element={<Navigate to="/ai-tools" replace />} />
                    <Route path="/tools/*" element={<Navigate to="/ai-tools" replace />} />
                    <Route path="/for-gps" element={<ForGPs />} />
                    <Route path="/resources" element={<ResourcesIndex />} />
                    <Route path="/resources/glossary" element={<Glossary />} />
                    <Route path="/resources/glossary/:slug" element={<GlossaryTerm />} />
                    <Route path="/resources/templates" element={<Templates />} />
                    <Route path="/resources/templates/:slug" element={<TemplateDetail />} />
                    <Route path="/resources/articles" element={<ArticlesIndex />} />
                    <Route path="/resources/articles/:slug" element={<ArticleDetail />} />
                    {/* Public alias for SEO-canonical /articles/<slug> URLs. */}
                    <Route path="/articles/:slug" element={<ArticleDetail />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                    <Route path="/verify-email-change" element={<VerifyEmailChange />} />
                    <Route path="/view/:token" element={<SharedParticipantView />} />
                    <Route path="/ai-tools" element={<AIToolsRoute><AIToolsIndex /></AIToolsRoute>} />
                    <Route path="/ai-tools/statement-explainer" element={<AIToolsRoute><StatementDecoderTool /></AIToolsRoute>} />
                    {/* NAMING-1 v3 §12.2: statement-decoder renamed to statement-explainer. Old URL redirects (SPA; prod edge should serve a real 301), query params preserved. */}
                    <Route path="/ai-tools/statement-decoder" element={<StubRedirect to="/ai-tools/statement-explainer" />} />
                    <Route path="/ai-tools/invoice-checker" element={<AIToolsRoute><InvoiceCheckerTool /></AIToolsRoute>} />
                    <Route path="/ai-tools/budget-calculator" element={<AIToolsRoute><BudgetCalculatorTool /></AIToolsRoute>} />
                    <Route path="/ai-tools/provider-price-checker" element={<AIToolsRoute><PriceCheckerTool /></AIToolsRoute>} />
                    <Route path="/ai-tools/provider-price-checker/how-it-works" element={<ProviderPriceExplainer />} />
                    <Route path="/tools/price-checker/history" element={<RequireAuth><PriceCheckerHistory /></RequireAuth>} />
                    <Route path="/ai-tools/classification-self-check" element={<AIToolsRoute><ClassificationCheck /></AIToolsRoute>} />
                    <Route path="/ai-tools/reassessment-letter" element={<ReassessmentLetterRedirectOrPage />} />
                    <Route path="/ai-tools/letters-and-follow-ups" element={<AIToolsRoute><LettersFollowUps /></AIToolsRoute>} />
                    <Route path="/tools/letters-and-follow-ups/log" element={<RequireAuth><CorrespondenceLog /></RequireAuth>} />
                    <Route path="/tools/letters-and-follow-ups/:entryId" element={<RequireAuth><CorrespondenceDetail /></RequireAuth>} />
                    <Route path="/ai-tools/contribution-estimator" element={<AIToolsRoute><ContributionEstimator /></AIToolsRoute>} />
                    <Route path="/ai-tools/care-plan-reviewer" element={<AIToolsRoute><CarePlanReviewer /></AIToolsRoute>} />
                    {/* CPR-2 v1 Support Plan Reviewer rename per Aged Care Act 2024.
                        Both slugs render the same page; care-plan-reviewer stays
                        live for backward compatibility + SEO. */}
                    <Route path="/ai-tools/support-plan-reviewer" element={<AIToolsRoute><CarePlanReviewer /></AIToolsRoute>} />
                    <Route path="/tools/care-plan-reviewer" element={<StubRedirect to="/ai-tools/support-plan-reviewer" />} />
                    <Route path="/tools/support-plan-reviewer" element={<StubRedirect to="/ai-tools/support-plan-reviewer" />} />
                    <Route path="/app/tools/invoice-checker/list" element={<StubRedirect to="/ai-tools/invoice-checker" />} />
                    <Route path="/app/tools/invoice-checker" element={<StubRedirect to="/ai-tools/invoice-checker" />} />
                    <Route path="/app/tools/provider-price-checker" element={<StubRedirect to="/ai-tools/provider-price-checker" />} />
                    <Route path="/app/tools/reassessment-letter" element={<StubRedirect to="/ai-tools/reassessment-letter" />} />
                    <Route path="/ai-tools/family-coordinator" element={<AIToolsRoute><FamilyCoordinator /></AIToolsRoute>} />
                    {/* Aged Care Q&A, same tool, more honest URL. The
                        family-coordinator slug stays live for SEO + existing
                        backlinks; both render the Aged Care Q&A page. */}
                    <Route path="/ai-tools/aged-care-qa" element={<AIToolsRoute><FamilyCoordinator /></AIToolsRoute>} />

                    {/* Legal pages */}
                    <Route path="/legal/terms" element={<Terms />} />
                    <Route path="/legal/privacy" element={<Privacy />} />
                    <Route path="/legal/privacy/ppc-aggregate" element={<PrivacyPPCAggregate />} />
                    <Route path="/legal/ai-disclaimer" element={<AIDisclaimerPage />} />
                    <Route path="/legal/ai-intent" element={<AIIntent />} />
                    <Route path="/legal/accessibility" element={<Accessibility />} />
                    <Route path="/legal/cookies" element={<CookiesPage />} />
                    <Route path="/legal/refund-policy" element={<RefundPolicy />} />
                    <Route path="/legal/trial-terms" element={<TrialTerms />} />

                    {/* Resource sub-pages, redirect placeholders to the resources index for now */}
                    <Route path="/resources/blog" element={<StubRedirect to="/resources/articles" />} />
                    <Route path="/resources/guides" element={<StubRedirect to="/resources" />} />
                    <Route path="/resources/webinars" element={<StubRedirect to="/resources" />} />
                    <Route path="/press" element={<StubRedirect to="/contact" />} />
                    </Route>

                    {/* Auth pages */}
                    <Route path="/login" element={<PublicAuthOnly><Login /></PublicAuthOnly>} />
                    <Route path="/signup" element={<PublicAuthOnly><Signup /></PublicAuthOnly>} />
                    <Route path="/signup/free" element={<PublicAuthOnly><FreeSignup /></PublicAuthOnly>} />
                    <Route path="/forgot" element={<ForgotPassword />} />
                    <Route path="/reset" element={<ResetPassword />} />
                    <Route path="/invite" element={<InviteAccept />} />
                    <Route path="/billing/success" element={<BillingSuccess />} />
                    <Route path="/welcome" element={<Welcome />} />

                    {/* Authenticated app */}
                    <Route path="/onboarding" element={<RequireAuth requireHousehold={false}><Onboarding /></RequireAuth>} />
                    <Route path="/journey" element={<RequireAuth requireHousehold={false}><Journey /></RequireAuth>} />
                    <Route path="/app/pacing" element={<Navigate to="/app" replace />} />
                    <Route path="/app" element={<RequireAuth><Layout><CaregiverDashboard /></Layout></RequireAuth>} />
                    <Route path="/app/saved-checks" element={<RequireAuth requireHousehold={false}><SavedChecks /></RequireAuth>} />
                    <Route path="/app/statements" element={<RequireAuth><Layout><StatementsList /></Layout></RequireAuth>} />
                    <Route path="/app/statements/archived" element={<RequireAuth><Layout><ArchivedStatements /></Layout></RequireAuth>} />
                    <Route path="/app/statements/upload" element={<RequireAuth><Layout><StatementUpload /></Layout></RequireAuth>} />
                    <Route path="/app/statements/:id" element={<RequireAuth><Layout><StatementDetail /></Layout></RequireAuth>} />
                    <Route path="/app/statements/:id/compare" element={<RequireAuth><Layout><StatementCompare /></Layout></RequireAuth>} />
                    <Route path="/app/statements/:id/audit-log" element={<RequireAuth><Layout><StatementAuditLog /></Layout></RequireAuth>} />
                    <Route path="/app/invoices" element={<RequireAuth><Layout><InvoicesList /></Layout></RequireAuth>} />
                    <Route path="/app/invoices/:id" element={<RequireAuth><Layout><InvoiceDetail /></Layout></RequireAuth>} />
                    <Route path="/app/chat" element={<Navigate to="/app/ask-wayly" replace />} />
                    <Route path="/app/chat-legacy" element={<RequireAuth><Layout><Chat /></Layout></RequireAuth>} />
                    <Route path="/app/family" element={<Navigate to="/app/wall" replace />} />
                    <Route path="/app/audit" element={<RequireAuth><Layout><AuditLog /></Layout></RequireAuth>} />
                    <Route path="/app/documents" element={<RequireAuth><Layout><DocumentVault /></Layout></RequireAuth>} />
                    <Route path="/app/calendar" element={<RequireAuth><Layout><VisitCalendar /></Layout></RequireAuth>} />
                    <Route path="/app/budget-alerts" element={<RequireAuth><Layout><BudgetAlerts /></Layout></RequireAuth>} />
                    <Route path="/app/budget" element={<Navigate to="/app/budget-alerts" replace />} />
                    <Route path="/app/provider-switch" element={<RequireAuth><Layout><ToolLockGate><ProviderSwitch /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/at-hm" element={<RequireAuth><Layout><AthmTracker /></Layout></RequireAuth>} />
                    <Route path="/app/care-plans" element={<RequireAuth><Layout><CarePlanStore /></Layout></RequireAuth>} />
                    <Route path="/app/care-plans/compare/:leftId/:rightId" element={<RequireAuth><Layout><CarePlanCompare /></Layout></RequireAuth>} />
                    <Route path="/app/care-plans/:id" element={<RequireAuth><Layout><CarePlanDetail /></Layout></RequireAuth>} />
                    <Route path="/app/correspondence" element={<RequireAuth><Layout><Correspondence /></Layout></RequireAuth>} />
                    <Route path="/app/referrals" element={<RequireAuth><Layout><Referrals /></Layout></RequireAuth>} />
                    <Route path="/app/ratings" element={<RequireAuth><Layout><ProviderRatings /></Layout></RequireAuth>} />
                    <Route path="/app/reports" element={<RequireAuth><Layout><Reports /></Layout></RequireAuth>} />
                    <Route path="/app/reports-legacy" element={<RequireAuth><Layout><SummaryReports /></Layout></RequireAuth>} />
                    <Route path="/app/participants" element={<RequireAuth><Layout><ParticipantsPage /></Layout></RequireAuth>} />
                    <Route path="/app/hospital" element={<RequireAuth><Layout><HospitalLiaison /></Layout></RequireAuth>} />
                    <Route path="/app/wall" element={<RequireAuth><Layout><FamilyWall /></Layout></RequireAuth>} />
                    <Route path="/app/amendments" element={<RequireAuth><Layout><CarePlanAmendments /></Layout></RequireAuth>} />
                    <Route path="/app/scenarios" element={<RequireAuth><Layout><ScenarioCapture /></Layout></RequireAuth>} />
                    <Route path="/app/timeline" element={<RequireAuth><Layout><ParticipantTimeline /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/timeline" element={<RequireAuth><Layout><ParticipantTimeline /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/cases/:cid" element={<RequireAuth><Layout><CaseDetail /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/cases" element={<RequireAuth><Layout><ParticipantCases /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id" element={<RequireAuth><Layout><ParticipantProfile /></Layout></RequireAuth>} />
                    <Route path="/app/me" element={<RequireAuth><Layout><MeRedirect /></Layout></RequireAuth>} />
                    <Route path="/admin/lca1" element={<RequireAuth><Layout><LCA1Admin /></Layout></RequireAuth>} />
                    <Route path="/settings/notifications" element={<RequireAuth><Layout><NotificationSettings /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/statement-pairs/:pid" element={<RequireAuth><Layout><StatementPairReview /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/contribution-position" element={<RequireAuth><Layout><ContributionPosition /></Layout></RequireAuth>} />
                    <Route path="/app/contribution-position" element={<RequireAuth><Layout><ContributionPosition /></Layout></RequireAuth>} />
                    <Route path="/app/tools/contribution-estimator/hardship-walkthrough" element={<RequireAuth><Layout><HardshipWalkthrough /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/voice-check" element={<RequireAuth><Layout><VoiceCheck /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/complaints" element={<RequireAuth><Layout><ComplaintsList /></Layout></RequireAuth>} />
                    <Route path="/app/tools/provider-price-checker/quality/:providerName" element={<RequireAuth><Layout><ProviderQualityDetail /></Layout></RequireAuth>} />
                    <Route path="/app/tools/provider-price-checker/compare" element={<RequireAuth><Layout><ProviderComparison /></Layout></RequireAuth>} />
                    <Route path="/app/carer/self-assessment" element={<RequireAuth><Layout><ToolLockGate><CarerSelfAssessment /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/carer/handover-pack" element={<RequireAuth><Layout><ToolLockGate><HandoverPack /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/budget-scenarios" element={<RequireAuth><Layout><BudgetScenarios /></Layout></RequireAuth>} />
                    <Route path="/app/weekly-budget" element={<RequireAuth><Layout><WeeklyBudget /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/attendance" element={<RequireAuth><Layout><AttendanceLog /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/coordinator" element={<RequireAuth><Layout><FamilyCoordinatorHub /></Layout></RequireAuth>} />
                    <Route path="/app/csc/stream-mix-and-iat" element={<RequireAuth><Layout><ToolLockGate><CscStreamMixIat /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/athm/projects" element={<RequireAuth><Layout><ToolLockGate><AthmProjects /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/chsp/tools" element={<RequireAuth><Layout><ToolLockGate><ChspTools /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/short-term-pathways" element={<RequireAuth><Layout><ToolLockGate><ShortTermPathways /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/letters" element={<Navigate to="/tools/letters-and-follow-ups/log" replace />} />
                    <Route path="/app/ask-wayly" element={<RequireAuth><Layout><ToolLockGate><AskWaylyV2 /></ToolLockGate></Layout></RequireAuth>} />
                    <Route path="/app/ask-wayly-v2" element={<Navigate to="/app/ask-wayly" replace />} />
                    <Route path="/app/participants/:id/switches" element={<RequireAuth><Layout><SwitchesList /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/switches/:sid/decision" element={<RequireAuth><Layout><SwitchDecisionWalkthrough /></Layout></RequireAuth>} />
                    <Route path="/app/participants/:id/switches/:sid/settlement" element={<RequireAuth><Layout><SwitchSettlement /></Layout></RequireAuth>} />
                    <Route path="/settings" element={<RequireAuth requireHousehold={false}><Layout><Settings /></Layout></RequireAuth>} />
                    <Route path="/settings/:tab" element={<RequireAuth requireHousehold={false}><Layout><Settings /></Layout></RequireAuth>} />
                    <Route path="/support" element={<RequireAuth requireHousehold={false}><Layout><MySupport /></Layout></RequireAuth>} />
                    <Route path="/support/:ticketId" element={<RequireAuth requireHousehold={false}><Layout><MySupport /></Layout></RequireAuth>} />

                    {/* Adviser plan portal, multi-client list view */}
                    <Route path="/adviser" element={<Navigate to="/app" replace />} />
                    <Route path="/adviser/brand" element={<Navigate to="/app" replace />} />
                    <Route path="/adviser/scenarios" element={<Navigate to="/app" replace />} />
                    <Route path="/adviser/alerts" element={<Navigate to="/app" replace />} />

                    {/* Admin, completely separate auth system (TOTP 2FA, role-based).
                        AdminApp manages its own auth via AdminAuthContext. */}
                    <Route path="/admin/*" element={<AdminApp />} />

                    {/* Legacy /insights/* URLs → resources hub (SEO 301-style) */}
                    <Route path="/insights" element={<Navigate to="/resources" replace />} />
                    <Route path="/insights/*" element={<InsightsRedirect />} />

                    <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
                </ErrorBoundary>
            </BrowserRouter>
                </ParticipantsProvider>
            </AuthProvider>
            </ThemeProvider>
            </GoogleOAuthProvider>
        </HelmetProvider>
    );
}

export default App;
