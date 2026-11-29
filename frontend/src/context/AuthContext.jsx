import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, setAuthToken, setRefreshToken, setReadOnlyMode } from "@/lib/api";
import { track } from "@/lib/analytics";
import { ga4Track } from "@/lib/ga4";
import { setSentryUser, clearSentryUser } from "@/lib/sentry";

const AuthContext = createContext(null);

// Helper used by both bootstrap + refresh paths to keep the axios read-only
// interceptor in sync with the latest user state.
function _syncReadOnly(u) {
    if (!u) { setReadOnlyMode(false); return; }
    // Canonical access_state from the backend. Admins are always "active".
    if (u.access_state) { setReadOnlyMode(u.access_state === "view_only"); return; }
    // Legacy fallback (older /auth/me without access_state).
    const plan = (u.plan || "").toLowerCase();
    const isPaid = plan === "solo" || plan === "family";
    setReadOnlyMode(!isPaid && u.subscription_status === "expired");
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [household, setHousehold] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshHousehold = useCallback(async () => {
        try {
            const { data } = await api.get("/household");
            setHousehold(data || null);
        } catch {
            setHousehold(null);
        }
    }, []);

    const refreshUser = useCallback(async () => {
        try {
            const { data } = await api.get("/auth/me");
            setUser(data);
            _syncReadOnly(data);
            return data;
        } catch {
            return null;
        }
    }, []);

    const bootstrap = useCallback(async () => {
        // CRITICAL: If returning from Emergent OAuth, skip the /me check ,
        // AuthCallback will exchange the session_id first.
        if (typeof window !== "undefined" && window.location.hash?.includes("session_id=")) {
            setLoading(false);
            return;
        }
        const token = localStorage.getItem("kindred_token");
        if (!token) {
            setLoading(false);
            return;
        }
        try {
            const { data } = await api.get("/auth/me");
            setUser(data);
            _syncReadOnly(data);
            if (data?.id) setSentryUser(data.id);
            await refreshHousehold();
        } catch {
            setAuthToken(null);
            setRefreshToken(null);
            setUser(null);
            _syncReadOnly(null);
            clearSentryUser();
        } finally {
            setLoading(false);
        }
    }, [refreshHousehold]);

    useEffect(() => {
        bootstrap();
    }, [bootstrap]);

    /**
     * login: returns either:
     *   - `{ user }` (immediately authenticated, no 2FA)
     *   - `{ requires_mfa: true, temp_token }` (caller must drive the 2FA UI
     *     and then call `verifyMfa(temp_token, code)` to finish)
     */
    const login = async (email, password) => {
        const { data } = await api.post("/auth/login", { email, password });
        if (data?.requires_mfa && data?.temp_token) {
            return { requires_mfa: true, temp_token: data.temp_token };
        }
        setAuthToken(data.token);
        setRefreshToken(data.refresh_token || null);
        setUser(data.user);
        _syncReadOnly(data.user);
        if (data?.user?.id) setSentryUser(data.user.id);
        try { track.login({ method: "email" }); track.identify(data.user); } catch (_) { /* analytics best-effort */ }
        await refreshHousehold();
        return data.user;
    };

    const verifyMfa = async (tempToken, code) => {
        const { data } = await api.post("/auth/mfa/verify", { temp_token: tempToken, code });
        setAuthToken(data.token);
        setRefreshToken(data.refresh_token || null);
        setUser(data.user);
        _syncReadOnly(data.user);
        if (data?.user?.id) setSentryUser(data.user.id);
        try { track.login({ method: "email-2fa" }); track.identify(data.user); } catch (_) { /* analytics best-effort */ }
        await refreshHousehold();
        return data.user;
    };

    const signup = async (payload, opts = {}) => {
        const { data } = await api.post("/auth/signup", payload);
        setAuthToken(data.token);
        setRefreshToken(data.refresh_token || null);
        if (data?.user?.id) setSentryUser(data.user.id);
        // Paid-plan signups show a 6-digit email verify step before Stripe
        // Checkout. Setting the user here would trip PublicAuthOnly and redirect
        // Signup away before that UI can mount, so callers can defer it. The
        // token is still persisted, so authed calls + checkout work, and
        // bootstrap() hydrates the user on return from Checkout.
        if (!opts.deferUser) {
            setUser(data.user);
        }
        return data.user;
    };

    // completeGoogleAuth now takes a Google ID token (credential) from Google
    // Identity Services / expo-auth-session and posts it to /auth/google.
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS,
    // THIS BREAKS THE AUTH.
    const completeGoogleAuth = async (credential) => {
        const { data } = await api.post("/auth/google", { credential });
        setAuthToken(data.token);
        setRefreshToken(data.refresh_token || null);
        setUser(data.user);
        if (data?.user?.id) setSentryUser(data.user.id);
        try { track.login({ method: "google" }); track.identify(data.user); } catch (_) { /* analytics best-effort */ }
        // GA4 sign_up for Google, only when this is a BRAND-NEW account.
        // /auth/google is find-or-create, so we treat a just-created account
        // (created_at within the last 2 minutes) as a signup; returning-user
        // logins never count. Deduped by user id.
        try {
            const createdMs = data?.user?.created_at ? Date.parse(data.user.created_at) : NaN;
            if (!Number.isNaN(createdMs) && (Date.now() - createdMs) < 120000) {
                ga4Track.signUp(data.user.id, { signup_method: "google", plan_type: data.user.plan });
            }
        } catch (_) { /* analytics best-effort */ }
        await refreshHousehold();
        setLoading(false);
        return data.user;
    };

    // CONV-1 F4: complete a passwordless sign-in. Mirrors `login` for the
    // token/user handling + MFA contract so the magic-link landing page can
    // reuse all the same session wiring.
    const completeMagicLink = async (token) => {
        const { data } = await api.post("/auth/magic-link/verify", { token });
        if (data?.requires_mfa && data?.temp_token) {
            return { requires_mfa: true, temp_token: data.temp_token };
        }
        setAuthToken(data.token);
        setRefreshToken(data.refresh_token || null);
        setUser(data.user);
        _syncReadOnly(data.user);
        if (data?.user?.id) setSentryUser(data.user.id);
        try { track.login({ method: "magic-link" }); track.identify(data.user); } catch (_) { /* analytics best-effort */ }
        await refreshHousehold();
        return data.user;
    };

    // CONV (card enforcement): back out of the card step. Deletes the
    // incomplete paid signup server-side (scoped to pending_payment accounts
    // only) and clears the local session so nothing lingers.
    const abandonSignup = async () => {
        try { await api.delete("/auth/abandon-signup"); } catch (_) { /* best-effort */ }
        setAuthToken(null);
        setRefreshToken(null);
        setUser(null);
        _syncReadOnly(null);
        try { clearSentryUser(); } catch (_) { /* no-op */ }
    };

    const logout = async () => {
        try { await api.post("/auth/logout"); } catch { /* ignore */ }
        try { track.logout(); track.reset(); } catch (_) { /* analytics best-effort */ }
        // PERSONA-1, clear cached persona bundle + preview override so a
        // role switch inside the same tab can't briefly show cached tokens.
        try {
            const { clearPersonaCache, setPersonaPreview } = await import("@/lib/persona");
            clearPersonaCache();
            setPersonaPreview(null);
        } catch (_) { /* best-effort */ }
        // Reset appearance to light on logout so the next session / new
        // session always starts in light mode (never inherits dark).
        try {
            ["wayly:app:appearance", "wayly:marketing:appearance", "kindred_theme"].forEach((k) => localStorage.removeItem(k));
            const raw = localStorage.getItem("wayly_a11y_v1");
            if (raw) {
                const p = JSON.parse(raw);
                p.dark = false;
                localStorage.setItem("wayly_a11y_v1", JSON.stringify(p));
            }
            document.documentElement.classList.remove("theme-dark");
            document.documentElement.setAttribute("data-theme", "light");
            // Reset any in-memory appearance state (ThemeProvider override,
            // AccessibilityWidget prefs) so a same-tab logout returns to light
            // immediately, clearing localStorage alone never touches React
            // state, so the old dark pref would otherwise re-apply on re-render.
            window.dispatchEvent(new Event("wayly:appearance-reset"));
        } catch (_) { /* best-effort */ }
        setAuthToken(null);
        setRefreshToken(null);
        setUser(null);
        setHousehold(null);
        _syncReadOnly(null);
        clearSentryUser();
    };

    return (
        <AuthContext.Provider
            value={{ user, household, loading, login, verifyMfa, signup, logout, abandonSignup, refreshHousehold, refreshUser, setUser, completeGoogleAuth, completeMagicLink }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
