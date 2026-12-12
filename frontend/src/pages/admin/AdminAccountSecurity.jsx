import React, { useEffect, useState, useCallback } from "react";
import { ShieldAlert, Loader2, Search, RefreshCw, Ban, RotateCcw, Trash2, Activity, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { adminApi } from "./AdminAuthContext";
import { useAdminAuth } from "./AdminAuthContext";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// AdminAccountSecurity — recent signups + sign-in activity review.
// Lets the owner spot and remove suspicious / bot accounts, see where each
// signup and login came from (IP + device), and suspend or delete an account.
// ---------------------------------------------------------------------------

function fmtTime(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString("en-AU", { dateStyle: "short", timeStyle: "short" });
    } catch { return iso; }
}

const EVENT_LABEL = {
    signup: "Signed up",
    login_success: "Signed in (password)",
    magic_link_request: "Requested sign-in link",
    magic_link_login: "Signed in (link)",
};

function Pill({ children, bg, fg, border, testid }) {
    return (
        <span data-testid={testid} style={{
            background: bg, color: fg, border: `1px solid ${border}`,
            padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
        }}>{children}</span>
    );
}

function ActivityDrawer({ user, onClose }) {
    const [rows, setRows] = useState(null);
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const r = await adminApi.get("/admin/security/auth-audit", { params: { user_id: user.id, limit: 100 } });
                if (alive) setRows(r.data?.events || []);
            } catch (e) {
                if (alive) { setRows([]); toast.error("Could not load activity"); }
            }
        })();
        return () => { alive = false; };
    }, [user.id]);

    return (
        <div data-testid="activity-drawer" onClick={onClose} style={{
            position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", display: "flex", justifyContent: "flex-end", zIndex: 100,
        }}>
            <div onClick={(e) => e.stopPropagation()} style={{
                width: "min(560px, 96vw)", height: "100%", background: "var(--admin-surface)",
                borderLeft: "1px solid var(--admin-border)", padding: 24, overflowY: "auto",
            }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                    <h3 style={{ margin: 0, fontSize: 18 }}>Sign-in activity</h3>
                    <button data-testid="activity-close" onClick={onClose} aria-label="Close" style={{ background: "none", border: 0, cursor: "pointer", color: "var(--admin-muted)" }}><X size={20} /></button>
                </div>
                <div style={{ fontSize: 13, color: "var(--admin-muted)", marginBottom: 16 }}>{user.email}</div>
                {rows === null ? (
                    <div style={{ textAlign: "center", padding: 40, color: "var(--admin-muted)" }}><Loader2 size={24} className="kindred-spin" /></div>
                ) : rows.length === 0 ? (
                    <div style={{ color: "var(--admin-muted)", fontSize: 13 }}>No recorded sign-in activity for this account.</div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {rows.map((e) => (
                            <div key={e.id} style={{ border: "1px solid var(--admin-border)", borderRadius: 10, padding: 12 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                                    <strong style={{ fontSize: 13 }}>{EVENT_LABEL[e.event] || e.event}</strong>
                                    <span style={{ fontSize: 12, color: "var(--admin-muted)" }}>{fmtTime(e.created_at)}</span>
                                </div>
                                <div style={{ fontSize: 12, marginTop: 4 }}>
                                    <span style={{ color: "var(--admin-muted)" }}>IP:</span> <code style={{ background: "var(--admin-bg)", padding: "1px 6px", borderRadius: 4 }}>{e.ip || "—"}</code>
                                    {e.event === "magic_link_request" && (
                                        <span style={{ marginLeft: 8 }}>{e.account_found ? "· account exists" : "· no account (ignored)"}</span>
                                    )}
                                </div>
                                {e.user_agent && <div style={{ fontSize: 11, color: "var(--admin-muted)", marginTop: 4, wordBreak: "break-word" }}>{e.user_agent}</div>}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function AdminAccountSecurity() {
    const { admin } = useAdminAuth();
    const isSuper = admin?.admin_role === "super_admin";
    const [signups, setSignups] = useState(null);
    const [q, setQ] = useState("");
    const [busyId, setBusyId] = useState(null);
    const [activityUser, setActivityUser] = useState(null);

    const load = useCallback(async () => {
        try {
            const r = await adminApi.get("/admin/security/recent-signups", { params: { limit: 100 } });
            setSignups(r.data?.signups || []);
        } catch (e) {
            toast.error(e?.response?.data?.detail || "Could not load signups");
            setSignups([]);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const suspend = async (u) => {
        const reason = window.prompt(`Suspend ${u.email}? Their access is blocked immediately and active sessions end. Reason (optional):`, "Suspicious / abusive signup");
        if (reason === null) return;
        setBusyId(u.id);
        try {
            await adminApi.post(`/admin/users/${u.id}/suspend`, { reason });
            toast.success("Account suspended");
            await load();
        } catch (e) { toast.error(e?.response?.data?.detail || "Could not suspend"); }
        finally { setBusyId(null); }
    };

    const reinstate = async (u) => {
        setBusyId(u.id);
        try {
            await adminApi.post(`/admin/users/${u.id}/reinstate`);
            toast.success("Account reinstated");
            await load();
        } catch (e) { toast.error(e?.response?.data?.detail || "Could not reinstate"); }
        finally { setBusyId(null); }
    };

    const remove = async (u) => {
        if (!window.confirm(`Permanently DELETE ${u.email}? This removes the account and its data and cannot be undone.`)) return;
        setBusyId(u.id);
        try {
            await adminApi.delete(`/admin/users/${u.id}`);
            toast.success("Account deleted");
            await load();
        } catch (e) { toast.error(e?.response?.data?.detail || "Could not delete"); }
        finally { setBusyId(null); }
    };

    const filtered = (signups || []).filter((u) => {
        if (!q.trim()) return true;
        const s = q.trim().toLowerCase();
        return (u.email || "").toLowerCase().includes(s) || (u.name || "").toLowerCase().includes(s) || (u.signup_ip || "").includes(s);
    });

    return (
        <div data-testid="admin-account-security-page" style={{ padding: "0 24px 32px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Signups &amp; Access</h1>
                    <p style={{ margin: "4px 0 0", color: "var(--admin-muted)", fontSize: 13, maxWidth: 680 }}>
                        Newest accounts with where each one signed up and last signed in. Suspend blocks access and ends sessions immediately; delete removes the account for good. Open an account to see its full sign-in history.
                    </p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ position: "relative" }}>
                        <Search size={15} style={{ position: "absolute", left: 10, top: 9, color: "var(--admin-muted)" }} />
                        <input
                            data-testid="signup-search"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Search email, name or IP"
                            style={{ padding: "7px 10px 7px 30px", borderRadius: 8, border: "1px solid var(--admin-border)", background: "var(--admin-bg)", color: "var(--admin-text)", fontSize: 13, width: 240 }}
                        />
                    </div>
                    <button data-testid="refresh-signups" onClick={load} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--admin-border)", background: "transparent", color: "var(--admin-text)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {signups === null ? (
                <div style={{ textAlign: "center", padding: 60, color: "var(--admin-muted)" }}>
                    <Loader2 size={28} className="kindred-spin" /><div style={{ marginTop: 12 }}>Loading signups…</div>
                </div>
            ) : filtered.length === 0 ? (
                <div data-testid="empty-state" style={{ textAlign: "center", padding: 60, background: "var(--admin-surface)", border: "1px dashed var(--admin-border)", borderRadius: 12, color: "var(--admin-muted)" }}>
                    No accounts match.
                </div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {filtered.map((u) => (
                        <div
                            key={u.id}
                            data-testid={`signup-row-${u.id}`}
                            style={{
                                background: "var(--admin-surface)", border: "1px solid var(--admin-border)", borderRadius: 12, padding: 16,
                                opacity: u.suspended ? 0.7 : 1,
                            }}
                        >
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                                    <strong style={{ fontSize: 14 }}>{u.name || "—"}</strong>
                                    <span style={{ fontSize: 13, color: "var(--admin-muted)" }}>{u.email}</span>
                                    <Pill bg="rgba(99,102,241,0.10)" fg="#3730A3" border="rgba(99,102,241,0.30)">{(u.plan || "free").toUpperCase()}</Pill>
                                    {u.admin_role && <Pill testid={`admin-badge-${u.id}`} bg="rgba(220,38,38,0.10)" fg="#991B1B" border="rgba(220,38,38,0.30)">ADMIN</Pill>}
                                    {u.suspended
                                        ? <Pill testid={`suspended-badge-${u.id}`} bg="rgba(220,38,38,0.10)" fg="#991B1B" border="rgba(220,38,38,0.30)">SUSPENDED</Pill>
                                        : (u.email_verified
                                            ? <Pill bg="rgba(16,185,129,0.10)" fg="#065F46" border="rgba(16,185,129,0.30)">VERIFIED</Pill>
                                            : <Pill bg="rgba(217,119,6,0.10)" fg="#92400E" border="rgba(217,119,6,0.30)">UNVERIFIED</Pill>)}
                                </div>
                                <div style={{ display: "flex", gap: 6 }}>
                                    <button data-testid={`view-activity-${u.id}`} onClick={() => setActivityUser(u)} title="View sign-in activity"
                                        style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--admin-border)", background: "transparent", color: "var(--admin-text)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                                        <Activity size={14} /> Activity
                                    </button>
                                    {!u.admin_role && (u.suspended ? (
                                        <button data-testid={`reinstate-${u.id}`} onClick={() => reinstate(u)} disabled={busyId === u.id}
                                            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--admin-border)", background: "transparent", color: "var(--admin-text)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                                            <RotateCcw size={14} /> Reinstate
                                        </button>
                                    ) : (
                                        <button data-testid={`suspend-${u.id}`} onClick={() => suspend(u)} disabled={busyId === u.id}
                                            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(217,119,6,0.4)", background: "rgba(217,119,6,0.08)", color: "#92400E", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                                            <Ban size={14} /> Suspend
                                        </button>
                                    ))}
                                    {isSuper && !u.admin_role && (
                                        <button data-testid={`delete-${u.id}`} onClick={() => remove(u)} disabled={busyId === u.id}
                                            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(220,38,38,0.4)", background: "rgba(220,38,38,0.08)", color: "#991B1B", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                                            <Trash2 size={14} /> Delete
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8, fontSize: 12, marginTop: 10 }}>
                                <div><span style={{ color: "var(--admin-muted)" }}>Signed up:</span> {fmtTime(u.created_at)}</div>
                                <div><span style={{ color: "var(--admin-muted)" }}>Signup IP:</span> <code style={{ background: "var(--admin-bg)", padding: "1px 6px", borderRadius: 4 }}>{u.signup_ip || "—"}</code></div>
                                <div><span style={{ color: "var(--admin-muted)" }}>Last sign-in:</span> {fmtTime(u.last_login_at)}</div>
                                <div><span style={{ color: "var(--admin-muted)" }}>Last IP:</span> <code style={{ background: "var(--admin-bg)", padding: "1px 6px", borderRadius: 4 }}>{u.last_login_ip || "—"}</code></div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {activityUser && <ActivityDrawer user={activityUser} onClose={() => setActivityUser(null)} />}
        </div>
    );
}
