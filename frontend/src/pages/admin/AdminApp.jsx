import React, { useEffect, useState, useCallback, useMemo } from "react";
import { NavLink, Routes, Route, useNavigate, Navigate } from "react-router-dom";
import { toast } from "sonner";
import "./admin.css";
import {
    LayoutDashboard, Users, CreditCard, Bot, Headphones, Megaphone, FileText,
    LineChart, Lock, Settings, UserCog, Search, Bell, LogOut, ShieldAlert,
    Menu, Mail, Inbox, Gauge, LifeBuoy, Send,
} from "lucide-react";
import { AdminAuthProvider, useAdminAuth, adminApi } from "./AdminAuthContext";
import AdminLogin from "./AdminLogin";
import AdminAcceptInvite from "./AdminAcceptInvite";

// ---------- Sidebar nav model (Section 1) ----------

const NAV = [
    {
        section: null,
        items: [{ to: "/admin", label: "Overview", icon: LayoutDashboard, end: true, testid: "admin-nav-overview" }],
    },
    {
        section: "Founder",
        items: [
            { to: "/admin/command-centre", label: "Command Centre", icon: Gauge, testid: "admin-nav-command-centre" },
            { to: "/admin/marketing-spend", label: "Marketing Spend", icon: Megaphone, testid: "admin-nav-marketing-spend" },
            { to: "/admin/marketing-assets", label: "Marketing Assets", icon: FileText, testid: "admin-nav-marketing-assets" },
            { to: "/admin/social-publishing", label: "Social Publishing", icon: Send, testid: "admin-nav-social-publishing" },
            { to: "/admin/growth-engine", label: "Growth Engine", icon: LineChart, testid: "admin-nav-growth-engine" },
            { to: "/admin/growth-pipeline", label: "Growth Pipeline", icon: LifeBuoy, testid: "admin-nav-growth-pipeline" },
        ],
        rolesAllowed: ["super_admin", "operations_admin"],
    },
    {
        section: "User Management",
        items: [
            { to: "/admin/users", label: "All Users", icon: Users, testid: "admin-nav-users" },
            { to: "/admin/households", label: "Households", icon: Users, testid: "admin-nav-households" },
            { to: "/admin/flagged", label: "Flagged Accounts", icon: ShieldAlert, testid: "admin-nav-flagged" },
        ],
    },
    {
        section: "Subscriptions & Billing",
        items: [
            { to: "/admin/subscriptions", label: "Active", icon: CreditCard, testid: "admin-nav-subs" },
            { to: "/admin/payments", label: "Payments", icon: CreditCard, testid: "admin-nav-payments" },
            { to: "/admin/refunds", label: "Refunds", icon: CreditCard, testid: "admin-nav-refunds" },
            { to: "/admin/revenue", label: "Revenue Reports", icon: LineChart, testid: "admin-nav-revenue" },
        ],
    },
    {
        section: "AI & Tools",
        items: [
            { to: "/admin/decoder-log", label: "Decoder Log", icon: Bot, testid: "admin-nav-decoder" },
            { to: "/admin/anomaly-log", label: "Anomaly Log", icon: Bot, testid: "admin-nav-anomaly" },
            { to: "/admin/tool-stats", label: "Tool Usage", icon: LineChart, testid: "admin-nav-tools" },
            { to: "/admin/review-queue", label: "Review Queue", icon: ShieldAlert, testid: "admin-nav-review" },
        ],
    },
    {
        section: "Support",
        items: [
            { to: "/admin/support-inbox", label: "Unified Inbox", icon: Inbox, testid: "admin-nav-support-inbox" },
            { to: "/admin/enquiries", label: "Enquiries", icon: Mail, testid: "admin-nav-enquiries" },
            { to: "/admin/support", label: "Support", icon: Headphones, testid: "admin-nav-support" },
            { to: "/admin/macros", label: "Macros", icon: FileText, testid: "admin-nav-macros" },
        ],
    },
    {
        section: "Communications",
        items: [
            { to: "/admin/campaigns", label: "Campaigns", icon: Megaphone, testid: "admin-nav-campaigns" },
            { to: "/admin/email-templates", label: "Templates", icon: FileText, testid: "admin-nav-emailtpl" },
            { to: "/admin/notifications", label: "Notification Log", icon: Bell, testid: "admin-nav-notiflog" },
        ],
    },
    {
        section: "Content",
        items: [
            { to: "/admin/help-centre", label: "Help Centre", icon: LifeBuoy, testid: "admin-nav-help-centre" },
            { to: "/admin/blog", label: "Blog", icon: FileText, testid: "admin-nav-blog" },
            { to: "/admin/glossary", label: "Glossary", icon: FileText, testid: "admin-nav-glossary" },
            { to: "/admin/templates-library", label: "Templates Library", icon: FileText, testid: "admin-nav-tpllib" },
            { to: "/admin/changelog", label: "Changelog", icon: FileText, testid: "admin-nav-changelog" },
            { to: "/admin/seo/indexnow", label: "IndexNow", icon: FileText, testid: "admin-nav-indexnow" },
        ],
    },
    {
        section: "Analytics",
        items: [
            { to: "/admin/analytics-product", label: "Product Analytics", icon: LineChart, testid: "admin-nav-pa" },
        ],
    },
    {
        section: "Security",
        items: [
            { to: "/admin/security-alerts", label: "Security Alerts", icon: ShieldAlert, testid: "admin-nav-secalerts" },
            { to: "/admin/security/signups", label: "Signups & Access", icon: Users, testid: "admin-nav-signups-access" },
            { to: "/admin/audit-log", label: "Audit Log", icon: Lock, testid: "admin-nav-audit" },
            { to: "/admin/sessions", label: "Admin Sessions", icon: Lock, testid: "admin-nav-sessions" },
            { to: "/admin/data-requests", label: "Data Requests", icon: Lock, testid: "admin-nav-datareq" },
        ],
    },
    {
        section: "Platform",
        items: [
            { to: "/admin/health", label: "System Health", icon: Settings, testid: "admin-nav-health" },
            { to: "/admin/health-watchdog", label: "Health Watchdog", icon: Settings, testid: "admin-nav-watchdog" },
            { to: "/admin/jobs", label: "Jobs Queue", icon: Settings, testid: "admin-nav-jobs" },
            { to: "/admin/cache", label: "Cache", icon: Settings, testid: "admin-nav-cache" },
            { to: "/admin/feature-flags", label: "Feature Flags", icon: Settings, testid: "admin-nav-ff" },
            { to: "/admin/maintenance", label: "Maintenance", icon: Settings, testid: "admin-nav-maint" },
        ],
        rolesAllowed: ["super_admin", "operations_admin"],
    },
    {
        section: "Cost & Usage",
        items: [
            { to: "/admin/decoder-cost", label: "Decoder Cost", icon: LineChart, testid: "admin-nav-decoder-cost" },
            { to: "/admin/llm-cost", label: "LLM Cost & Breaker", icon: LineChart, testid: "admin-nav-llm-cost" },
        ],
        rolesAllowed: ["super_admin", "operations_admin"],
    },
    {
        section: "Data & Platform",
        items: [
            { to: "/admin/program-reference", label: "INDEX-1 Registry", icon: FileText, testid: "admin-nav-index1" },
            { to: "/admin/exports", label: "Data Exports", icon: FileText, testid: "admin-nav-exports" },
            { to: "/admin/devices", label: "Push Devices", icon: Bell, testid: "admin-nav-devices" },
            { to: "/admin/cms/reviewers", label: "CMS Reviewers", icon: UserCog, testid: "admin-nav-reviewers" },
            { to: "/admin/v2/purge-queue", label: "V2 Purge Queue", icon: ShieldAlert, testid: "admin-nav-v2-purge" },
            { to: "/admin/preferences", label: "Preferences", icon: Settings, testid: "admin-nav-preferences" },
        ],
        rolesAllowed: ["super_admin", "operations_admin"],
    },
    {
        section: "Admin",
        items: [
            { to: "/admin/admins", label: "Admin Accounts", icon: UserCog, testid: "admin-nav-admins" },
            { to: "/admin/statements", label: "All Statements", icon: FileText, testid: "admin-nav-statements" },
        ],
        rolesAllowed: ["super_admin"],
    },
];

// ---------- Guards & layout ----------

function RequireAdmin({ children }) {
    const { admin, loading } = useAdminAuth();
    if (loading) return <div className="admin-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", color: "var(--admin-muted)" }}>Checking session…</div>;
    if (!admin) return <Navigate to="/admin/login" replace />;
    return children;
}

function AdminShell({ children }) {
    const { admin, logout } = useAdminAuth();
    const nav = useNavigate();
    const [cmdkOpen, setCmdkOpen] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    // Shared theme state (top-bar + /admin/preferences stay in sync via
    // a custom "wayly:admin-theme" event). Default = "light".
    const [theme, setTheme] = useAdminTheme();
    const [density] = useAdminDensity();

    useEffect(() => {
        const handler = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "k") {
                e.preventDefault();
                setCmdkOpen((v) => !v);
            }
            if (e.key === "Escape") setCmdkOpen(false);
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, []);

    const filteredNav = useMemo(() =>
        NAV.filter((s) => !s.rolesAllowed || s.rolesAllowed.includes(admin?.admin_role)),
    [admin]);

    const onLogout = async () => {
        await logout();
        nav("/admin/login", { replace: true });
    };

    return (
        <div className="admin-root" data-theme={theme} data-density={density} style={{ display: "flex", minHeight: "100vh" }}>
            {/* Mobile overlay */}
            {drawerOpen && (
                <div onClick={() => setDrawerOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 30 }} />
            )}

            {/* Sidebar */}
            <aside className="admin-sidebar"
                style={{
                    width: 240, flexShrink: 0, position: "sticky", top: 0, height: "100vh", overflowY: "auto",
                    zIndex: 40,
                    transform: drawerOpen ? "translateX(0)" : undefined,
                }}
                data-testid="admin-sidebar"
            >
                <div style={{ padding: "16px 14px", borderBottom: "1px solid var(--admin-border)", display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--admin-muted)" }}>Wayly</span>
                    <span style={{ color: "var(--admin-red)", fontWeight: 800, fontSize: 16 }}>Admin</span>
                </div>
                <nav style={{ padding: "8px 0" }}>
                    {filteredNav.map((sec, i) => (
                        <div key={i}>
                            {sec.section && <div className="admin-nav-section">{sec.section}</div>}
                            {sec.items.map((it) => (
                                <NavLink key={it.to} to={it.to} end={it.end}
                                    onClick={() => setDrawerOpen(false)}
                                    data-testid={it.testid}
                                    className={({ isActive }) => `admin-nav-item ${isActive ? "active" : ""}`}>
                                    <it.icon size={15} />
                                    <span>{it.label}</span>
                                </NavLink>
                            ))}
                        </div>
                    ))}
                </nav>
            </aside>

            {/* Main */}
            <div style={{ flex: 1, minWidth: 0 }}>
                <header className="admin-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px", position: "sticky", top: 0, zIndex: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <button onClick={() => setDrawerOpen(true)} className="admin-btn admin-btn-secondary" style={{ padding: "6px", display: "none" }} data-testid="admin-mobile-menu">
                            <Menu size={16} />
                        </button>
                        <button onClick={() => setCmdkOpen(true)} className="admin-btn admin-btn-secondary"
                            style={{ display: "flex", alignItems: "center", gap: 8, width: 320, justifyContent: "flex-start", color: "var(--admin-muted)" }}
                            data-testid="admin-search-trigger">
                            <Search size={14} />
                            <span style={{ flex: 1, textAlign: "left" }}>Search users, households, tickets…</span>
                            <kbd style={{ fontSize: 11, padding: "2px 6px", background: "var(--admin-bg)", borderRadius: 4, border: "1px solid var(--admin-border)" }}>⌘K</kbd>
                        </button>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        <div className="admin-theme-toggle" role="group" aria-label="Theme">
                            <button aria-pressed={theme === "light"} onClick={() => setTheme("light")} data-testid="admin-theme-light" title="Light">L</button>
                            <button aria-pressed={theme === "system"} onClick={() => setTheme("system")} data-testid="admin-theme-system" title="System">S</button>
                            <button aria-pressed={theme === "dark"} onClick={() => setTheme("dark")} data-testid="admin-theme-dark" title="Dark">D</button>
                        </div>
                        <button className="admin-btn admin-btn-secondary" style={{ padding: "6px" }} title="Notifications" data-testid="admin-bell">
                            <Bell size={15} />
                        </button>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div style={{ textAlign: "right" }}>
                                <div style={{ fontSize: 13, fontWeight: 600 }}>{admin?.name}</div>
                                <div style={{ fontSize: 11, color: "var(--admin-muted)" }}>{admin?.admin_role?.replace("_", " ")}</div>
                            </div>
                            <button onClick={onLogout} className="admin-btn admin-btn-secondary" style={{ padding: "6px 10px", display: "flex", alignItems: "center", gap: 4 }} data-testid="admin-logout">
                                <LogOut size={13} />
                            </button>
                        </div>
                    </div>
                </header>
                <main style={{ padding: 24 }}><AdminErrorBoundary>{children}</AdminErrorBoundary></main>
            </div>

            {cmdkOpen && <CmdK onClose={() => setCmdkOpen(false)} />}
        </div>
    );
}

// ---------- Cmd+K skeleton ----------
function CmdK({ onClose }) {
    const [q, setQ] = useState("");
    const nav = useNavigate();
    const items = NAV.flatMap((s) => s.items).filter((i) => !q || i.label.toLowerCase().includes(q.toLowerCase()));
    return (
        <div className="admin-cmdk-overlay" onClick={onClose} data-testid="admin-cmdk">
            <div className="admin-cmdk" onClick={(e) => e.stopPropagation()}>
                <div style={{ padding: 12, borderBottom: "1px solid var(--admin-border)" }}>
                    <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
                        placeholder="Search users, households, tickets, pages…"
                        className="admin-input" style={{ border: 0, fontSize: 16 }} data-testid="admin-cmdk-input" />
                </div>
                <div style={{ maxHeight: 360, overflowY: "auto", padding: "8px 0" }}>
                    {items.length === 0 ? (
                        <div style={{ padding: 16, color: "var(--admin-muted)", fontSize: 13 }}>No matches.</div>
                    ) : items.slice(0, 12).map((it) => (
                        <div key={it.to}
                            onClick={() => { nav(it.to); onClose(); }}
                            className="admin-nav-item" style={{ borderLeft: 0, cursor: "pointer" }}>
                            <it.icon size={14} />
                            <span>{it.label}</span>
                        </div>
                    ))}
                </div>
                <div style={{ padding: "8px 12px", borderTop: "1px solid var(--admin-border)", fontSize: 11, color: "var(--admin-muted)", display: "flex", justifyContent: "space-between" }}>
                    <span>↑↓ move · ↵ select</span>
                    <span>esc to close</span>
                </div>
            </div>
        </div>
    );
}

// ---------- Pages (Overview, Users, Statements/Households/Payments imported below) ----------

import { AdminAnalytics, AdminUsers, AdminHouseholds, AdminPayments, AdminStatements, Placeholder } from "./AdminPages";
import { P0P1_ROUTES, P0P1_BUILT_PATHS } from "./AdminPhaseB";
import { useAdminTheme } from "./useAdminTheme";
import { useAdminDensity } from "./useAdminDensity";
import AdminUserProfile from "./AdminUserProfile";
import {
    AdminDecoderLog, AdminAnomalyLog, AdminToolStats, AdminSubscriptions,
    AdminFailedPayments, AdminRefunds, AdminRevenue,
} from "./AdminPhaseC";
import {
    AdminTickets, AdminTicketDetail, AdminMacros, AdminCampaigns,
    AdminEmailTemplates, AdminNotificationLog, AdminSubscribers,
} from "./AdminPhaseD";
import {
    AdminAuditLog, AdminSessions, AdminDataRequests,
    AdminFeatureFlags, AdminSystemHealth, AdminAccounts,
} from "./AdminPhaseE";
import {
    AdminArticles, AdminGlossary, AdminTemplatesLibrary, AdminChangelog,
} from "./AdminPhaseE2";
import AdminIndexNow from "./AdminIndexNow";
import AdminSecurityAlerts from "./AdminSecurityAlerts";
import AdminAccountSecurity from "./AdminAccountSecurity";
import AdminEnquiries from "./AdminEnquiries";
import AdminErrorBoundary from "./AdminErrorBoundary";
import { AdminSupport, AdminSupportDetail, AdminSupportDefects, AdminSupportMacros } from "./AdminSupport";
import AdminSupportInbox from "./AdminSupportInbox";
import AdminMarketingSpend from "./AdminMarketingSpend";
import AdminCommandCentre from "./AdminCommandCentre";
import AdminHelpCentre from "./AdminHelpCentre";
import AdminGrowthEngine from "./AdminGrowthEngine";
import AdminGrowthPipeline from "./AdminGrowthPipeline";
import AdminMarketingAssets from "./AdminMarketingAssets";
import AdminSocialPublishing from "./AdminSocialPublishing";

function AdminRoutes() {
    return (
        <AdminShell>
            <Routes>
                <Route index element={<AdminAnalytics />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="users/:userId" element={<AdminUserProfile />} />
                <Route path="households" element={<AdminHouseholds />} />
                <Route path="payments" element={<AdminPayments />} />
                <Route path="statements" element={<AdminStatements />} />
                {/* Phase C */}
                <Route path="decoder-log" element={<AdminDecoderLog />} />
                <Route path="anomaly-log" element={<AdminAnomalyLog />} />
                <Route path="tool-stats" element={<AdminToolStats />} />
                <Route path="subscriptions" element={<AdminSubscriptions defaultStatus="active" label="Active Subscriptions" testid="admin-subs" />} />
                <Route path="refunds" element={<AdminRefunds />} />
                <Route path="revenue" element={<AdminRevenue />} />
                {/* Phase D */}
                <Route path="tickets" element={<AdminTickets />} />
                <Route path="tickets/:ticketId" element={<AdminTicketDetail />} />
                <Route path="macros" element={<AdminMacros />} />
                <Route path="campaigns" element={<AdminCampaigns />} />
                <Route path="email-templates" element={<AdminEmailTemplates />} />
                <Route path="notifications" element={<AdminNotificationLog />} />
                <Route path="newsletter-subscribers" element={<AdminSubscribers />} />
                {/* Phase E1, Security / System / Admin CRUD */}
                <Route path="audit-log" element={<AdminAuditLog />} />
                <Route path="sessions" element={<AdminSessions />} />
                <Route path="data-requests" element={<AdminDataRequests />} />
                <Route path="security-alerts" element={<AdminSecurityAlerts />} />
                <Route path="security/signups" element={<AdminAccountSecurity />} />
                <Route path="feature-flags" element={<AdminFeatureFlags />} />
                <Route path="health" element={<AdminSystemHealth />} />
                <Route path="maintenance" element={<AdminSystemHealth />} />
                <Route path="admins" element={<AdminAccounts />} />
                {/* Phase E2, Content CMS */}
                <Route path="blog" element={<AdminArticles />} />
                <Route path="glossary" element={<AdminGlossary />} />
                <Route path="templates-library" element={<AdminTemplatesLibrary />} />
                <Route path="changelog" element={<AdminChangelog />} />
                {/* SEO ops */}
                <Route path="seo/indexnow" element={<AdminIndexNow />} />
                {/* Contact-form enquiries inbox */}
                <Route path="enquiries" element={<AdminEnquiries />} />
                {/* SUP-2, Canonical Wayly Support console (parallel to legacy /tickets) */}
                <Route path="support" element={<AdminSupport />} />
                <Route path="support/defects" element={<AdminSupportDefects />} />
                <Route path="support/macros" element={<AdminSupportMacros />} />
                <Route path="support/:ticketId" element={<AdminSupportDetail />} />
                {/* Phase 3A.1 unified inbox + Phase 5A Founder Command Centre */}
                <Route path="support-inbox" element={<AdminSupportInbox />} />
                <Route path="command-centre" element={<AdminCommandCentre />} />
                <Route path="marketing-spend" element={<AdminMarketingSpend />} />
                <Route path="marketing-assets" element={<AdminMarketingAssets />} />
                <Route path="social-publishing" element={<AdminSocialPublishing />} />
                <Route path="help-centre" element={<AdminHelpCentre />} />
                <Route path="growth-engine" element={<AdminGrowthEngine />} />
                <Route path="growth-pipeline" element={<AdminGrowthPipeline />} />
                {/* P0 + P1 pages (AdminPhaseB) */}
                {P0P1_ROUTES.map((r) => <Route key={r.path} path={r.path} element={r.element} />)}
                {/* Fallback placeholders for any nav entry that remains unbuilt */}
                {NAV.flatMap((s) => s.items).map((it) => {
                    const path = it.to.replace("/admin/", "").replace("/admin", "");
                    if (!path) return null;
                    if ([
                        "users", "households", "payments", "statements",
                        "decoder-log", "anomaly-log", "tool-stats",
                        "subscriptions", "refunds", "revenue",
                        "tickets", "macros", "campaigns",
                        "email-templates", "notifications", "newsletter-subscribers",
                        "audit-log", "sessions", "data-requests",
                        "security-alerts", "security/signups",
                        "feature-flags", "health", "maintenance", "admins",
                        "blog", "glossary", "templates-library", "changelog",
                        "seo/indexnow", "support", "enquiries",
                        "support-inbox", "command-centre", "marketing-spend", "help-centre",
                        "growth-engine", "growth-pipeline", "marketing-assets", "social-publishing",
                    ].includes(path) || P0P1_BUILT_PATHS.has(path)) return null;
                    return <Route key={it.to} path={path} element={<Placeholder label={it.label} />} />;
                })}
            </Routes>
        </AdminShell>
    );
}

// ---------- Root component (handles login route inline) ----------

/**
 * While the admin console is mounted, the ADMIN theme (not the consumer app's)
 * drives <html>. Without this, a user who set the CONSUMER app to dark mode
 * left `html.theme-dark` / `html[data-theme="dark"]` in place, whose global
 * rules bled into the light-designed admin surfaces (white headings on white
 * cards, black inputs) and made the console unreadable. On unmount we restore
 * whatever theme the consumer app had.
 */
function useSyncHtmlToAdminTheme(theme) {
    useEffect(() => {
        const html = document.documentElement;

        const effOf = (t) => {
            const prefersDark = typeof window !== "undefined" && window.matchMedia
                && window.matchMedia("(prefers-color-scheme: dark)").matches;
            if (t === "system") return prefersDark ? "dark" : "light";
            return t === "dark" ? "dark" : "light";
        };

        let applying = false;
        const apply = () => {
            const eff = effOf(theme);
            const wantDark = eff === "dark";
            if (html.getAttribute("data-theme") === eff
                && html.classList.contains("theme-dark") === wantDark) return;
            applying = true;
            html.setAttribute("data-theme", eff);
            html.classList.toggle("theme-dark", wantDark);
            applying = false;
        };
        apply();

        // The consumer ThemeProvider (a parent) re-applies its own theme to
        // <html> via a useEffect on mount / refresh / state change, which would
        // re-introduce the dark bleed into the light-designed admin surfaces.
        // A MutationObserver re-asserts the ADMIN theme the instant anything
        // else touches <html>, so the console always wins while it is mounted.
        let obs = null;
        if (typeof MutationObserver !== "undefined") {
            obs = new MutationObserver(() => {
                if (applying) return;
                apply();
            });
            obs.observe(html, { attributes: true, attributeFilter: ["class", "data-theme"] });
        }

        return () => {
            if (obs) obs.disconnect();
            // Restore the CONSUMER theme (mirrors ThemeProvider: stored pref,
            // else light, the consumer app ignores OS dark unless chosen).
            let pref = null;
            try { pref = window.localStorage.getItem("wayly:app:appearance"); } catch { /* ignore */ }
            const consumerEff = pref === "dark" ? "dark" : "light";
            html.setAttribute("data-theme", consumerEff);
            html.classList.toggle("theme-dark", consumerEff === "dark");
        };
    }, [theme]);
}

export default function AdminApp() {
    const [theme] = useAdminTheme();
    useSyncHtmlToAdminTheme(theme);
    return (
        <AdminAuthProvider>
            <Routes>
                <Route path="login" element={<AdminLogin />} />
                <Route path="accept-invite" element={<AdminAcceptInvite />} />
                <Route path="*" element={<RequireAdmin><AdminRoutes /></RequireAdmin>} />
            </Routes>
        </AdminAuthProvider>
    );
}

export { adminApi };
