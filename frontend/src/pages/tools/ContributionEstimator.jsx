import React, { useEffect, useMemo, useRef, useState } from "react";
import useScrollToResult from "@/hooks/useScrollToResult";
import { trackToolComplete } from "@/lib/metaPixel";
import { Link } from "react-router-dom";
import MarketingHeader from "@/components/MarketingHeader";
import Footer from "@/components/Footer";
import ToolRelatedLinks from "@/components/ToolRelatedLinks";
import ReportIssueButton from "@/components/ReportIssueButton";
import ToolExplainer from "@/components/ToolExplainer";
import ToolHero from "@/components/ToolHero";
import HcpBridgeLine from "@/components/HcpBridgeLine";
import ToolWalkthroughVideo from "@/components/ToolWalkthroughVideo";
import ToolGate from "@/components/ToolGate";
import ContributionSampleResult from "@/components/tool-samples/ContributionSampleResult";
import { ScreenshotStatement } from "@/components/Screenshots";
import useToolAccess from "@/hooks/useToolAccess";
import { useAuth } from "@/context/AuthContext";
import FreeAllowanceBadge from "@/components/FreeAllowanceBadge";
import AIAccuracyBanner, { TOOL_DISCLAIMERS } from "@/components/AIAccuracyBanner";
import { useParticipants } from "@/context/ParticipantsContext";
import { useParticipantPrefill } from "@/hooks/useParticipantPrefill";
import { api, formatAUD2, formatAUD } from "@/lib/api";
import { usePersonaTier1 } from "@/lib/persona";
import { Loader2, Sparkles, ArrowRight, ArrowLeft, ChevronDown, ChevronUp, Info, Calendar, ShieldCheck, LifeBuoy, FileDown, TrendingUp, Check, CheckCircle2, RefreshCcw, Compass, Wallet, SlidersHorizontal } from "lucide-react";
import SeoHead, { softwareApplicationLd, howToLd, faqLd, breadcrumbLd } from "@/seo/SeoHead";
import { SEO } from "@/seo/pageConfig";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import {
    AutomatedDecisionDisclosure,
    DataFreshnessIndicator,
    ArtifactGeneration,
    isEnabled,
} from "@/uxf";
import { useTheme } from "@/uxf/theme";

/* =========================================================================
   CE-2 v1.1, Support at Home Contribution Estimator
   Workstreams C (input form), D (result sections 1-4), E (result 5-8).
   Backend: POST /api/ce2/calculate.
   ========================================================================= */

const _toolJsonLd = (cfg) => {
    const blocks = [softwareApplicationLd({
        name: cfg.toolName, description: cfg.toolDesc, url: `https://wayly.com.au${cfg.path}`,
    })];
    if (cfg.howTo) blocks.push(howToLd(cfg.howTo));
    if (cfg.faqs) blocks.push(faqLd(cfg.faqs));
    blocks.push(breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Tools", url: "/ai-tools" },
        { name: cfg.toolName, url: cfg.path },
    ]));
    return blocks;
};

const ASSESSMENT_OPTIONS = [
    { v: "have_classification", label: "I have my Support at Home classification" },
    { v: "awaiting_classification", label: "I've been assessed but don't have my classification yet" },
    { v: "not_assessed", label: "I have not been assessed yet" },
];

const ENTRY_PATHS = [
    { v: "not_assessed",              label: "I have not been assessed yet",                                    desc: "Range shown across Class 3, 5 and 8." },
    { v: "hcp_pre_sep_2024",          label: "I was on a Home Care Package on or before 12 September 2024",   desc: "No-worse-off principle applies." },
    { v: "npq_pre_sep_2024",          label: "I was on the National Priority Queue before 12 September 2024", desc: "No-worse-off principle applies." },
    { v: "hcp_post_sep_pre_nov_2025", label: "I started my Home Care Package between 13 Sep 2024 and 31 Oct 2025", desc: "Transitional Support at Home rates." },
    { v: "post_nov_2025",             label: "I started (or will start) Support at Home from 1 November 2025",    desc: "Standard arrangements apply." },
];

const PENSION_STATUS = [
    { v: "full_pension", label: "Full Age Pension" },
    { v: "part_pension", label: "Part Age Pension" },
    { v: "cshc",         label: "Self-funded with a Commonwealth Seniors Health Card" },
    { v: "self_funded",  label: "Self-funded, no CSHC" },
];

const CLASSIFICATION_OPTIONS = [
    ["class_1", "Class 1, lowest care needs"],
    ["class_2", "Class 2"],
    ["class_3", "Class 3"],
    ["class_4", "Class 4"],
    ["class_5", "Class 5"],
    ["class_6", "Class 6"],
    ["class_7", "Class 7"],
    ["class_8", "Class 8, highest care needs"],
    ["transitional_1", "Transitional HCP Level 1"],
    ["transitional_2", "Transitional HCP Level 2"],
    ["transitional_3", "Transitional HCP Level 3"],
    ["transitional_4", "Transitional HCP Level 4"],
    ["rcp", "Restorative Care Pathway"],
    ["eolp", "End of Life Pathway"],
];

const CE2_ENDPOINT = "/ce2/calculate";
const CE_DRAFT_KEY = "ce2.draft.v1";
const CE2_CONSTANTS_ENDPOINT = "/ce2/constants";
const CE2_PDF_ENDPOINT = "/ce2/pdf";
const _fmt = (n) => (n == null || Number.isNaN(n) ? "," : formatAUD2(n));


export default function ContributionEstimator() {
    const access = useToolAccess();
    const { user } = useAuth();
    // CONV-1 D2: a logged-in Free member runs the metered Contribution Estimator in-app.
    const isFreeTier = !!user && user.access_state === "free";
    const { active: activeParticipant } = useParticipants();
    const [form, setForm] = useState(() => defaultForm(activeParticipant));
    const [constants, setConstants] = useState(null);
    const [result, setResult] = useState(null);
    const resultRef = useScrollToResult(Boolean(result));
    // Meta Pixel: fire ToolComplete once when a result is shown (no params, no user data).
    const toolCompleteRef = useRef(false);
    useEffect(() => {
        if (result && !toolCompleteRef.current) { toolCompleteRef.current = true; trackToolComplete(); }
        else if (!result) { toolCompleteRef.current = false; }
    }, [result]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [cscBadge, setCscBadge] = useState(null); // { primary, date }
    const [step, setStep] = useState(0);
    const [resumed, setResumed] = useState(false);
    const hydratedRef = useRef(false);

    // Sync person_name with active participant.
    useParticipantPrefill({
        value: form.person_name,
        onChange: (name) => setForm((f) => ({ ...f, person_name: name })),
    });

    useEffect(() => {
        api.get(CE2_CONSTANTS_ENDPOINT).then((r) => setConstants(r.data?.constants || null)).catch(() => {});
    }, []);

    // CSC-1 prefill hook (CE-2 v1.2). If the user recently completed a
    // Classification Self-Check, prefill their classification and show a
    // badge on the form. The user can still override.
    useEffect(() => {
        try {
            const raw = window.localStorage.getItem("csc.run.latest.v1");
            if (!raw) return;
            const payload = JSON.parse(raw);
            const primary = payload?.classification?.primary;
            if (!primary || primary < 1 || primary > 8) return;
            const runAt = payload?.run_at ? new Date(payload.run_at) : null;
            // Only trust runs from the last 90 days
            if (runAt && (Date.now() - runAt.getTime()) > 90 * 24 * 3600 * 1000) return;
            setForm((f) => ({ ...f, assessment_status: "have_classification", classification: `class_${primary}` }));
            setCscBadge({ primary, date: runAt ? runAt.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : null });
        } catch { /* ignore */ }
    }, []);

    // ---- Wizard progress save: persist the form + step so the user can pick
    // up where they left off on their next visit (or start over). ----
    useEffect(() => {
        if (result || !hydratedRef.current) return;
        try {
            window.localStorage.setItem(CE_DRAFT_KEY, JSON.stringify({ form, step, ts: new Date().toISOString() }));
        } catch { /* ignore quota */ }
    }, [form, step, result]);

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(CE_DRAFT_KEY);
            if (raw) {
                const draft = JSON.parse(raw);
                // Only offer resume if the user actually progressed past step 1.
                if (draft && Number.isInteger(draft.step) && draft.step > 0 && draft.form) {
                    setForm((f) => ({ ...f, ...draft.form }));
                    setStep(Math.min(Math.max(draft.step, 0), WIZARD_STEPS.length - 1));
                    setResumed(true);
                }
            }
        } catch { /* ignore */ }
        hydratedRef.current = true;
    }, []);

    const resetDraft = () => {
        try { window.localStorage.removeItem(CE_DRAFT_KEY); } catch { /* noop */ }
        setForm(defaultForm(activeParticipant));
        setStep(0);
        setResumed(false);
        setResult(null);
    };

    const showFinancial = form.pension_status === "part_pension" || form.pension_status === "cshc";
    const showHcpFeeQuestion = form.entry_path === "hcp_pre_sep_2024";
    const showHcpLevel = form.entry_path === "hcp_pre_sep_2024" || form.entry_path === "hcp_post_sep_pre_nov_2025";
    const showClassificationPicker = form.assessment_status === "have_classification";

    const set = (patch) => { setForm((f) => ({ ...f, ...patch })); };

    const submit = async () => {
        setLoading(true); setError(null); setResult(null);
        try {
            const payload = buildPayload(form);
            const { data } = await api.post(CE2_ENDPOINT, payload);
            setResult(data);
            try { window.localStorage.removeItem(CE_DRAFT_KEY); } catch { /* noop */ }
        } catch (e) {
            setError(e?.response?.data?.detail || "Could not estimate contribution.");
        } finally { setLoading(false); }
    };

    if (access === "loading") return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolContribution} jsonLd={_toolJsonLd(SEO.toolContribution)} />
            <MarketingHeader />
            <div className="mx-auto max-w-4xl px-6 py-20 flex items-center justify-center text-muted-k"><Loader2 className="h-5 w-5 animate-spin" /></div>
            <Footer />
        </div>
    );
    if (access === "blocked" && !isFreeTier) return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolContribution} jsonLd={_toolJsonLd(SEO.toolContribution)} />
            <MarketingHeader />
            <ToolHero toolKey="contribution-estimator" wide />
            <ToolGate toolKey="contribution-estimator"><ScreenshotStatement /></ToolGate>
            <ContributionSampleResult />
            <ToolWalkthroughVideo slug="contribution-estimator" />
            <section className="max-w-5xl mx-auto px-4 sm:px-8"><ToolExplainer toolKey="contribution-estimator" /></section>
            <ToolRelatedLinks slug="contribution-estimator" />
            <Footer />
        </div>
    );

    return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolContribution} jsonLd={_toolJsonLd(SEO.toolContribution)} />
            <MarketingHeader />

            <ToolHero toolKey="contribution-estimator" wide />
                        <HcpBridgeLine className="mt-4" />

            <section className="mx-auto max-w-[1720px] px-6 pb-6" data-testid="ce-form">
                {resumed && !result && (
                    <div className="mb-5 p-3 rounded-lg bg-surface-2 border border-kindred flex items-center justify-between" data-testid="ce-resumed">
                        <div className="text-sm text-primary-k inline-flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#6d907d]" /> We picked up where you left off.
                        </div>
                        <button onClick={resetDraft} className="text-xs text-clay-k inline-flex items-center gap-1" data-testid="ce-restart">
                            <RefreshCcw className="h-3 w-3" /> Start over
                        </button>
                    </div>
                )}
                <FormBody
                    form={form} set={set} constants={constants}
                    step={step} setStep={setStep}
                    showFinancial={showFinancial}
                    showHcpFeeQuestion={showHcpFeeQuestion}
                    showHcpLevel={showHcpLevel}
                    showClassificationPicker={showClassificationPicker}
                    cscBadge={cscBadge}
                    isFreeTier={isFreeTier}
                    onSubmit={submit} loading={loading} error={error}
                />
            </section>

            {result && (
                <section ref={resultRef} id="ce-result" className="mx-auto max-w-[1720px] px-6 pb-16 space-y-5 scroll-mt-20" data-testid="ce-result">
                    <ResultScreen result={result} form={form} constants={constants} onEdit={() => setResult(null)} access={access} />
                </section>
            )}

            <ToolWalkthroughVideo slug="contribution-estimator" />
            <section className="max-w-5xl mx-auto px-4 sm:px-8"><ToolExplainer toolKey="contribution-estimator" /></section>
            <ToolRelatedLinks slug="contribution-estimator" />
            <AIAccuracyBanner disclaimer={TOOL_DISCLAIMERS?.contribution_estimator || TOOL_DISCLAIMERS?.default} className="max-w-5xl mx-auto px-4 sm:px-8 pb-16" />
            <Footer />
        </div>
    );
}


/* ---------- form helpers ---------- */

function defaultForm(activeParticipant) {
    const name = activeParticipant
        ? `${activeParticipant.first_name || ""} ${activeParticipant.last_name || ""}`.trim() || activeParticipant.name || ""
        : "";
    return {
        person_name: name,
        assessment_status: "have_classification",
        entry_path: "post_nov_2025",
        hcp_paid_fees: null,
        hcp_level_when_grandfathered: null,
        pension_status: "full_pension",
        relationship: "single",
        homeowner: true,
        income_excluding_pension: "",
        financial_assets: "",
        partner_income: "",
        partner_assets: "",
        classification: "class_5",
        mix_advanced: false,
        service_mix: { clinical: 30, independence: 45, everyday: 25 },
    };
}

function buildPayload(form) {
    const num = (v) => (v === "" || v == null ? null : Number(v));
    return {
        person_name: form.person_name || null,
        assessment_status: form.assessment_status,
        entry_path: form.entry_path,
        hcp_paid_fees: form.hcp_paid_fees,
        hcp_level_when_grandfathered: form.hcp_level_when_grandfathered,
        pension_status: form.pension_status,
        relationship: form.relationship,
        homeowner: !!form.homeowner,
        income_excluding_pension: num(form.income_excluding_pension),
        financial_assets: num(form.financial_assets),
        partner_income: form.relationship === "couple" ? num(form.partner_income) : null,
        partner_assets: form.relationship === "couple" ? num(form.partner_assets) : null,
        classification: form.assessment_status === "have_classification" ? form.classification : null,
        service_mix: form.service_mix,
        effective_date: new Date().toISOString().slice(0, 10),
    };
}


/* ---------- form body ---------- */

const WIZARD_STEPS = [
    { id: "situation", title: "Your Situation", desc: "Where you are in the Support at Home journey, this sets which rules apply to you.", Icon: Compass, accent: "#0E4D52", soft: "#E9F2F1" },
    { id: "money", title: "Your Money", desc: "Your pension, household and finances shape how much you contribute.", Icon: Wallet, accent: "#A5512B", soft: "#F7ECE3" },
    { id: "mix", title: "Service Mix", desc: "How your support splits across clinical, independence and everyday care.", Icon: SlidersHorizontal, accent: "#4E6E54", soft: "#ECF1EA" },
];

// Soft, brand-tinted decorative motif behind each step header, light and premium.
function StepArt({ accent, variant }) {
    return (
        <svg className="pointer-events-none absolute -top-10 -right-6 h-44 w-44 opacity-[0.12]" viewBox="0 0 200 200" aria-hidden="true">
            {variant === "situation" && (
                <g fill="none" stroke={accent} strokeWidth="11">
                    <circle cx="122" cy="82" r="66" />
                    <circle cx="122" cy="82" r="40" />
                    <circle cx="122" cy="82" r="15" fill={accent} stroke="none" />
                </g>
            )}
            {variant === "money" && (
                <g fill="none" stroke={accent} strokeWidth="10">
                    <ellipse cx="122" cy="48" rx="52" ry="17" />
                    <ellipse cx="122" cy="82" rx="52" ry="17" />
                    <ellipse cx="122" cy="116" rx="52" ry="17" />
                </g>
            )}
            {variant === "mix" && (
                <g>
                    <circle cx="122" cy="82" r="60" fill="none" stroke={accent} strokeWidth="10" />
                    <path d="M122 82 L122 22 A60 60 0 0 1 175 110 Z" fill={accent} />
                </g>
            )}
        </svg>
    );
}

function WizardStepper({ step, setStep }) {
    const { isDark } = useTheme();
    return (
        <div className="mb-5" data-testid="ce-stepper">
            <div className="flex items-center">
                {WIZARD_STEPS.map((s, i) => {
                    const done = i < step;
                    const active = i === step;
                    const Icon = s.Icon;
                    return (
                        <React.Fragment key={s.id}>
                            <button
                                type="button"
                                onClick={() => setStep(i)}
                                data-testid={`ce-step-${s.id}`}
                                aria-current={active ? "step" : undefined}
                                className="flex items-center gap-2.5 shrink-0 focus:outline-none group"
                            >
                                <span
                                    className="flex h-10 w-10 items-center justify-center rounded-2xl shadow-sm transition-all duration-300"
                                    style={{
                                        backgroundColor: done || active ? s.accent : "#FFFFFF",
                                        color: done || active ? "#FFFFFF" : "#9A9488",
                                        border: done || active ? "none" : "1px solid #E5DFD5",
                                        transform: active ? "scale(1.08)" : "scale(1)",
                                    }}
                                >
                                    {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                                </span>
                                <span className="hidden sm:block text-left leading-tight">
                                    <span className="block text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-muted-k">Step {i + 1}</span>
                                    <span className="block text-sm font-semibold" style={{ color: isDark ? (done || active ? "#FFFFFF" : "#C7C2B8") : (done || active ? s.accent : "#6b6459") }}>{s.title}</span>
                                </span>
                            </button>
                            {i < WIZARD_STEPS.length - 1 && (
                                <span className="mx-2 sm:mx-3 h-[3px] flex-1 rounded-full" style={{ backgroundColor: "#E9E3D8" }}>
                                    <span className="block h-full rounded-full transition-all duration-500" style={{ width: done ? "100%" : "0%", backgroundColor: s.accent }} />
                                </span>
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
}

function FormBody({ form, set, constants, showFinancial, showHcpFeeQuestion, showHcpLevel, showClassificationPicker, cscBadge, onSubmit, loading, error, step, setStep, isFreeTier }) {
    const { isDark } = useTheme();
    const meta = WIZARD_STEPS[step];
    const isLast = step === WIZARD_STEPS.length - 1;
    const next = () => setStep((s) => Math.min(s + 1, WIZARD_STEPS.length - 1));
    const back = () => setStep((s) => Math.max(s - 1, 0));
    const wizardRef = useRef(null);
    const firstRender = useRef(true);
    useEffect(() => {
        if (firstRender.current) { firstRender.current = false; return; }
        wizardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [step]);
    return (
        <div ref={wizardRef} className="scroll-mt-24" data-testid="ce-wizard">
            <WizardStepper step={step} setStep={setStep} />
            <div
                key={step}
                className="wayly-fade-up relative overflow-hidden rounded-3xl border shadow-sm p-6 sm:p-8"
                style={{ borderColor: isDark ? `${meta.accent}99` : `${meta.accent}2E`, background: isDark ? "linear-gradient(135deg, #123A3C 0%, #081E20 82%)" : `linear-gradient(135deg, ${meta.soft} 0%, #FBF8F3 62%)` }}
                data-testid={`ce-step-panel-${meta.id}`}
            >
                <StepArt accent={meta.accent} variant={meta.id} />
                <div className="relative flex items-center gap-3.5">
                    <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl text-white shadow" style={{ backgroundColor: meta.accent }}>
                        <meta.Icon className="h-6 w-6" />
                    </span>
                    <div>
                        <div className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]" style={{ color: isDark ? "rgba(255,255,255,0.75)" : meta.accent }}>Step {step + 1} of {WIZARD_STEPS.length}</div>
                        <h3 className="font-heading text-2xl sm:text-3xl text-primary-k tracking-tight">{meta.title}</h3>
                    </div>
                </div>
                <p className="relative mt-2 text-sm text-primary-k/70 max-w-xl leading-relaxed">{meta.desc}</p>

                <div className="relative mt-6 space-y-4">
                    {step === 0 && (
                        <>
                            <FieldRow label="Person's name (optional)">
                                <input
                                    type="text" value={form.person_name} onChange={(e) => set({ person_name: e.target.value })}
                                    placeholder="e.g. Louisa Davids" data-testid="ce-person-name"
                                    className="w-full rounded-md border border-kindred px-3 py-2 focus:outline-none focus:ring-2 ring-primary-k"
                                />
                            </FieldRow>
                            <FieldRow label="Which best describes your situation?" tone="teal">
                                <div className="space-y-2" data-testid="ce-entry-path">
                                    {ENTRY_PATHS.map((p) => (
                                        <RadioTile
                                            key={p.v}
                                            checked={form.entry_path === p.v}
                                            onClick={() => set({
                                                entry_path: p.v,
                                                assessment_status: p.v === "not_assessed" ? "not_assessed" : form.assessment_status,
                                                hcp_paid_fees: p.v === "hcp_pre_sep_2024" ? form.hcp_paid_fees : null,
                                                hcp_level_when_grandfathered: (p.v === "hcp_pre_sep_2024" || p.v === "hcp_post_sep_pre_nov_2025") ? form.hcp_level_when_grandfathered : null,
                                            })}
                                            label={p.label} sub={p.desc}
                                            testId={`ce-entry-${p.v}`}
                                        />
                                    ))}
                                </div>
                            </FieldRow>
                            {showHcpFeeQuestion && (
                                <FieldRow label="Did you pay any fees under your Home Care Package?" testId="ce-hcp-fee-followup">
                                    <div className="flex gap-2 flex-wrap">
                                        <PillButton active={form.hcp_paid_fees === false} onClick={() => set({ hcp_paid_fees: false })} testId="ce-hcp-fees-no">No, I never paid fees</PillButton>
                                        <PillButton active={form.hcp_paid_fees === true} onClick={() => set({ hcp_paid_fees: true })} testId="ce-hcp-fees-yes">Yes, I paid the basic daily fee, income-tested fee, or both</PillButton>
                                    </div>
                                    {form.hcp_paid_fees === false && (
                                        <div className="mt-3 rounded-lg bg-sage/10 border border-sage/25 p-3 text-sm text-primary-k" data-testid="ce-hcp-exempt-hint">
                                            <div className="flex items-start gap-2">
                                                <ShieldCheck className="h-4 w-4 mt-0.5 text-sage" />
                                                <div>You will not pay any Support at Home contribution. The no-worse-off rule guarantees a permanent zero because you paid no HCP fees.</div>
                                            </div>
                                        </div>
                                    )}
                                </FieldRow>
                            )}
                            {showHcpLevel && (
                                <FieldRow label="Which Home Care Package level were you on?">
                                    <select
                                        value={form.hcp_level_when_grandfathered || ""}
                                        onChange={(e) => set({ hcp_level_when_grandfathered: e.target.value ? Number(e.target.value) : null })}
                                        data-testid="ce-hcp-level"
                                        className="w-full rounded-md border border-kindred px-3 py-2"
                                    >
                                        <option value="">Choose your level</option>
                                        {[1,2,3,4].map((n) => <option key={n} value={n}>{`Level ${n}`}</option>)}
                                    </select>
                                </FieldRow>
                            )}
                            {form.entry_path !== "not_assessed" && (
                                <FieldRow label="Do you have a Support at Home classification?">
                                    <div className="space-y-2" data-testid="ce-assessment-status">
                                        {ASSESSMENT_OPTIONS.map((a) => (
                                            <RadioTile
                                                key={a.v}
                                                checked={form.assessment_status === a.v}
                                                onClick={() => set({ assessment_status: a.v })}
                                                label={a.label}
                                                testId={`ce-assessment-${a.v}`}
                                            />
                                        ))}
                                    </div>
                                </FieldRow>
                            )}
                            {showClassificationPicker && (
                                <FieldRow label="Your classification">
                                    {cscBadge && (
                                        <div className="mb-2 text-xs text-primary-k bg-surface-2 border border-kindred rounded-lg px-3 py-2 inline-flex items-center gap-2" data-testid="ce-csc-badge">
                                            <span className="inline-block h-2 w-2 rounded-full bg-[#6d907d]" />
                                            Based on your CSC run{cscBadge.date ? ` from ${cscBadge.date}` : ""}. You can change it below.
                                        </div>
                                    )}
                                    <select
                                        value={form.classification} onChange={(e) => set({ classification: e.target.value })}
                                        data-testid="ce-classification"
                                        className="w-full rounded-md border border-kindred px-3 py-2"
                                    >
                                        {CLASSIFICATION_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                </FieldRow>
                            )}
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <FieldRow label="Age Pension status" tone="sage">
                                <div className="grid sm:grid-cols-2 gap-2" data-testid="ce-pension-status">
                                    {PENSION_STATUS.map((p) => (
                                        <RadioTile
                                            key={p.v}
                                            checked={form.pension_status === p.v}
                                            onClick={() => set({ pension_status: p.v })}
                                            label={p.label}
                                            testId={`ce-pension-${p.v}`}
                                            compact
                                        />
                                    ))}
                                </div>
                            </FieldRow>
                            <div className="grid sm:grid-cols-2 gap-3" data-testid="ce-household-block">
                                <FieldRow label="Household" tone="gold">
                                    <div className="flex gap-2">
                                        <PillButton active={form.relationship === "single"} onClick={() => set({ relationship: "single" })} testId="ce-relationship-single">Single</PillButton>
                                        <PillButton active={form.relationship === "couple"} onClick={() => set({ relationship: "couple" })} testId="ce-relationship-couple">Couple</PillButton>
                                    </div>
                                </FieldRow>
                                <FieldRow label="Homeowner?" tone="gold">
                                    <div className="flex gap-2">
                                        <PillButton active={form.homeowner === true} onClick={() => set({ homeowner: true })} testId="ce-homeowner-yes">Yes</PillButton>
                                        <PillButton active={form.homeowner === false} onClick={() => set({ homeowner: false })} testId="ce-homeowner-no">No</PillButton>
                                    </div>
                                </FieldRow>
                            </div>
                            {showFinancial && (
                                <div className="rounded-xl border border-kindred bg-surface p-4 space-y-3" data-testid="ce-financial-details">
                                    <div>
                                        <div className="text-sm font-medium text-primary-k">Financial details (optional)</div>
                                        <MeansTestBracketHint constants={constants} form={form} />
                                    </div>
                                    <div className="grid sm:grid-cols-2 gap-3">
                                        <FieldRow label="Your assessable income (excl. pension), $ per year">
                                            <input
                                                type="number" min="0" step="1" value={form.income_excluding_pension}
                                                onChange={(e) => set({ income_excluding_pension: e.target.value })}
                                                data-testid="ce-income" placeholder="e.g. 19029"
                                                className="w-full rounded-md border border-kindred px-3 py-2 tabular-nums focus:outline-none focus:ring-2 ring-primary-k"
                                            />
                                        </FieldRow>
                                        <FieldRow label="Assessable assets (not including the family home)">
                                            <input
                                                type="number" min="0" step="1" value={form.financial_assets}
                                                onChange={(e) => set({ financial_assets: e.target.value })}
                                                data-testid="ce-assets" placeholder="e.g. 10000"
                                                className="w-full rounded-md border border-kindred px-3 py-2 tabular-nums focus:outline-none focus:ring-2 ring-primary-k"
                                            />
                                        </FieldRow>
                                    </div>
                                    {form.relationship === "couple" && (
                                        <div className="grid sm:grid-cols-2 gap-3" data-testid="ce-partner-block">
                                            <FieldRow label="Your partner's assessable income">
                                                <input
                                                    type="number" min="0" step="1" value={form.partner_income}
                                                    onChange={(e) => set({ partner_income: e.target.value })}
                                                    data-testid="ce-partner-income"
                                                    className="w-full rounded-md border border-kindred px-3 py-2 tabular-nums"
                                                />
                                            </FieldRow>
                                            <FieldRow label="Your partner's assessable assets">
                                                <input
                                                    type="number" min="0" step="1" value={form.partner_assets}
                                                    onChange={(e) => set({ partner_assets: e.target.value })}
                                                    data-testid="ce-partner-assets"
                                                    className="w-full rounded-md border border-kindred px-3 py-2 tabular-nums"
                                                />
                                            </FieldRow>
                                        </div>
                                    )}
                                    <PartPensionerTaperExample constants={constants} />
                                </div>
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <div>
                            <button
                                type="button" onClick={() => set({ mix_advanced: !form.mix_advanced })}
                                data-testid="ce-mix-toggle"
                                className="text-sm font-semibold text-primary-k inline-flex items-center gap-1 hover:text-terracotta transition-colors"
                            >
                                Service mix, defaults to 30 / 45 / 25 %
                                {form.mix_advanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </button>
                            {form.mix_advanced && (
                                <div className="mt-3 grid sm:grid-cols-3 gap-3" data-testid="ce-mix-inputs">
                                    {["clinical", "independence", "everyday"].map((k) => (
                                        <FieldRow key={k} label={`${k.charAt(0).toUpperCase() + k.slice(1)} %`}>
                                            <input
                                                type="number" min="0" max="100" value={form.service_mix[k]}
                                                onChange={(e) => set({ service_mix: { ...form.service_mix, [k]: Number(e.target.value) || 0 } })}
                                                data-testid={`ce-mix-${k}`}
                                                className="w-full rounded-md border border-kindred px-3 py-2 tabular-nums"
                                            />
                                        </FieldRow>
                                    ))}
                                </div>
                            )}
                            {form.mix_advanced && (
                                <div className="text-xs text-muted-k mt-1">Total: {form.service_mix.clinical + form.service_mix.independence + form.service_mix.everyday}%</div>
                            )}
                            <div className="mt-4 rounded-xl border border-kindred bg-surface p-4 text-sm text-primary-k/75 leading-relaxed" data-testid="ce-mix-hint">
                                Most people leave this on the standard split. Open it only if you know the care leans more clinical or everyday. When you&apos;re ready, see the estimate.
                            </div>
                        </div>
                    )}
                </div>

                {isLast && isFreeTier && (
                    <FreeAllowanceBadge tool="CONTRIBUTION_ESTIMATOR" noun="contribution estimate" nounPlural="contribution estimates" refreshKey={step} />
                )}
                <div className="relative mt-7 flex items-center justify-between gap-3">
                    {step > 0 ? (
                        <button
                            type="button" onClick={back} data-testid="ce-back"
                            className="inline-flex items-center gap-1.5 rounded-full border border-kindred bg-surface px-5 py-2.5 text-sm font-medium text-primary-k hover:bg-surface-2 transition-colors"
                        >
                            <ArrowLeft className="h-4 w-4" /> Back
                        </button>
                    ) : <span />}
                    {!isLast ? (
                        <button
                            type="button" onClick={next} data-testid="ce-next"
                            className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform hover:-translate-y-px"
                            style={{ backgroundColor: meta.accent }}
                        >
                            Continue <ArrowRight className="h-4 w-4" />
                        </button>
                    ) : (
                        <button
                            type="button" onClick={onSubmit} disabled={loading} data-testid="ce-submit"
                            className="inline-flex items-center gap-2 rounded-full px-7 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 transition-transform hover:-translate-y-px"
                            style={{ backgroundColor: "#0E4D52" }}
                        >
                            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                            See my estimate
                        </button>
                    )}
                </div>
            </div>
            {error && <div data-testid="ce-error" className="mt-3 text-sm text-terracotta">{typeof error === "string" ? error : JSON.stringify(error)}</div>}
        </div>
    );
}


const CE2_PERSONA_KEYS = [
    "ce2.results.hero_label",
    "ce2.results.hero",
    "ce2.results.government_share",
    "ce2.results.fee_exempt_hero",
    "ce2.results.fee_exempt_body",
];
const CE2_PERSONA_DEFAULTS = {
    "ce2.results.hero_label": "estimated weekly contribution",
    "ce2.results.hero": "This is what to expect to pay.",
    "ce2.results.government_share": "The government covers the rest, based on the income assessment.",
    "ce2.results.fee_exempt_hero": "No contribution will be payable.",
    "ce2.results.fee_exempt_body": (
        "Because of a Home Care Package before 12 September 2024 with no HCP fees, " +
        "the no-worse-off rule guarantees a permanent zero. No lifetime cap applies. " +
        "The rate will not change on reassessment."
    ),
};

/* ---------- result screen (8 sections) ---------- */

// Compact recap of the user's key answers, shown at the top of the results so
// they can sanity-check what the estimate was based on.
function EstimateRecap({ form }) {
    const entry = ENTRY_PATHS.find((p) => p.v === form.entry_path);
    const pension = PENSION_STATUS.find((p) => p.v === form.pension_status);
    const cls = CLASSIFICATION_OPTIONS.find(([v]) => v === form.classification);
    const chips = [
        entry && { Icon: Compass, label: entry.label },
        pension && { Icon: Wallet, label: pension.label },
        { Icon: Info, label: form.relationship === "couple" ? "Couple" : "Single" },
        { Icon: Info, label: form.homeowner ? "Homeowner" : "Non-homeowner" },
        cls && form.assessment_status === "have_classification" ? { Icon: SlidersHorizontal, label: cls[1] } : null,
    ].filter(Boolean);
    if (chips.length === 0) return null;
    return (
        <div className="rounded-2xl border border-kindred bg-surface p-4 sm:p-5" data-testid="ce-recap">
            <div className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-muted-k mb-2.5">Based on your answers</div>
            <div className="flex flex-wrap gap-2">
                {chips.map((c, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-kindred bg-surface-2/70 px-3 py-1.5 text-xs font-medium text-primary-k" data-testid={`ce-recap-chip-${i}`}>
                        <c.Icon className="h-3.5 w-3.5 text-primary-k/60" /> {c.label}
                    </span>
                ))}
            </div>
        </div>
    );
}

const _aud0 = (n) => "$" + Math.round(n).toLocaleString("en-AU");

// Item 2: live means-test bracket helper text, aware of relationship + homeowner.
function MeansTestBracketHint({ constants, form }) {
    const base = "The exact means-tested rate depends on your assessable income and assets. Leave both blank if you'd rather see a range for now.";
    if (!constants?.["means_test.income_free_area.individual"]) {
        return <p className="text-xs text-muted-k mt-1 leading-relaxed">{base}</p>;
    }
    const couple = form.relationship === "couple";
    const homeowner = !!form.homeowner;
    const g = (k) => constants[k]?.value;
    const incFree = couple ? g("means_test.income_free_area.couple_member") * 2 : g("means_test.income_free_area.individual");
    const incLimit = couple ? g("means_test.income_limit.couple") * 2 : g("means_test.income_limit.individual");
    const assetsFree = couple
        ? (homeowner ? g("means_test.assets_free_area.couple_homeowner") : g("means_test.assets_free_area.couple_non_homeowner"))
        : (homeowner ? g("means_test.assets_free_area.individual_homeowner") : g("means_test.assets_free_area.individual_non_homeowner"));
    const who = couple ? "a couple (combined)" : "a single person";
    const ownVerb = homeowner ? (couple ? "own" : "owns") : (couple ? "don't own" : "doesn't own");
    return (
        <div className="mt-1 space-y-1.5" data-testid="ce-means-test-hint">
            <p className="text-xs text-muted-k leading-relaxed">{base}</p>
            <p className="text-xs text-muted-k leading-relaxed">For {who} who {ownVerb} their home, the current brackets are:</p>
            <ul className="text-xs text-primary-k leading-relaxed grid gap-1">
                <li>At or below <strong>{_aud0(incFree)}</strong> assessable income a year: the <strong>minimum</strong> rate (5% Independence, 17.5% Everyday living).</li>
                <li>At or above <strong>{_aud0(incLimit)}</strong> income: the <strong>maximum</strong> rate (50% / 80%).</li>
                <li>Assets-free area: <strong>{_aud0(assetsFree)}</strong>. Income and assets are tested separately and the higher result applies.</li>
            </ul>
            <p className="text-[11px] text-muted-k">Thresholds as at 20/09/2026.</p>
        </div>
    );
}

// Item 4: worked example showing where a part pensioner lands between the bands.
function PartPensionerTaperExample({ constants }) {
    const incFree = constants?.["means_test.income_free_area.individual"]?.value ?? 5876;
    const incLimit = constants?.["means_test.income_limit.individual"]?.value ?? 105048;
    return (
        <details className="rounded-xl border border-kindred bg-surface-2 p-4" data-testid="ce-taper-example">
            <summary className="cursor-pointer text-sm font-medium text-primary-k">See a worked example: how the taper works</summary>
            <div className="mt-3 text-xs text-muted-k leading-relaxed space-y-2">
                <p><strong>Margaret</strong> is single, a part pensioner and owns her home. Her assessable income (excluding the pension) is about <strong>$28,000</strong> a year, with <strong>$120,000</strong> in savings.</p>
                <p>Her income is above the {_aud0(incFree)} income-free area but well below the {_aud0(incLimit)} upper limit, and her savings are under the assets-free area. So she lands partway up the scale, not at either end.</p>
                <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-primary-k">
                        <span>5% (full-pension floor)</span><span>50% (self-funded ceiling)</span>
                    </div>
                    <div className="relative mt-1 h-2.5 rounded-full bg-gradient-to-r from-emerald-200 to-rose-300">
                        <span className="absolute -top-0.5 h-3.5 w-1.5 rounded bg-primary-k" style={{ left: "32%" }} aria-hidden="true" />
                    </div>
                    <p className="mt-1 text-[11px]">Margaret lands around the lower third on Independence services. Most part pensioners sit here, not at the 50% ceiling.</p>
                </div>
                <p>Everyday living services work the same way between 17.5% and 80%. Your own rate comes from the income and assets figures Services Australia holds: this is an illustration, not advice.</p>
            </div>
        </details>
    );
}

function ResultScreen({ result, form, constants, onEdit, access }) {
    const { copy: personaCopy } = usePersonaTier1(CE2_PERSONA_KEYS, CE2_PERSONA_DEFAULTS);
    return (
        <>
            {result.is_fee_exempt ? (
                <FeeExemptHeadline result={result} onEdit={onEdit} personaCopy={personaCopy} />
            ) : result.range_mode ? (
                <RangeHeadline result={result} onEdit={onEdit} personaCopy={personaCopy} />
            ) : (
                <PointHeadline result={result} onEdit={onEdit} personaCopy={personaCopy} />
            )}

            <div className="flex justify-center -mt-1" data-testid="ce-rates-asat">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-kindred bg-surface-2 px-3 py-1 text-xs text-muted-k">Contribution rates as at 20/09/2026</span>
            </div>

            <EstimateRecap form={form} />

            {/* Section 2: Government-share hero bar */}
            {!result.range_mode && !result.is_fee_exempt && <GovernmentShareBar result={result} personaCopy={personaCopy} />}

            {/* Section 3: Rate breakdown */}
            {!result.is_fee_exempt && <RateBreakdown result={result} form={form} />}

            {/* Section 3b: Budget summary by service category (dollar breakdown) */}
            {!result.range_mode && !result.is_fee_exempt && result.category_breakdown?.length > 0 && (
                <BudgetBreakdown result={result} />
            )}

            {/* Section 4: Safety net */}
            {!result.is_fee_exempt && <SafetyNetPanel result={result} />}

            {/* Workstream L: HCP comparison. Rendered inline for entry paths 2 + 4,
                behind a toggle for 1 + 5, hidden entirely for path 3 (NPQ). */}
            <HcpComparisonPanel result={result} />

            {/* Section 6: What-if scenarios */}
            {!result.is_fee_exempt && <WhatIfPanel result={result} form={form} />}

            {/* Section 7: Also worth knowing */}
            <AlsoWorthKnowing result={result} />

            {/* Section 8: How this was calculated */}
            <HowThisWasCalculated result={result} form={form} constants={constants} />

            {/* UXF-1 v3 spec 3.22, data freshness indicator beside the DoH-sourced figures. */}
            {isEnabled("uxf_v3.provenance") && (
                <div className="pt-2 -mt-2">
                    <DataFreshnessIndicator
                        date="2026-09-20"
                        sourceUrl="https://www.health.gov.au/resources/publications/schedule-of-contributions-for-support-at-home-services"
                        sourceLabel="Department of Health, Schedule of Contributions for Support at Home"
                        testId="ce-freshness"
                    />
                </div>
            )}

            {/* UXF-1 v3 spec 3.23, automated decision disclosure. */}
            {isEnabled("uxf_v3.disclosure") && (
                <AutomatedDecisionDisclosure
                    contactUrl="/contact"
                    testId="ce-automated-decision"
                />
            )}

            {/* PDF download */}
            <PdfDownloadButton form={form} personName={result.person_name} />

            <ReportIssueButton variant="inline" toolName="Contribution Estimator" toolOutput={result} />

            {access !== "allowed" && (
                <div className="bg-surface-2 rounded-xl p-5 border border-kindred" data-testid="ce-signup-cta">
                    <div className="font-medium text-primary-k">Want this updated automatically as your statements arrive?</div>
                    <p className="text-sm text-muted-k mt-1">On a paid plan Wayly re-runs this estimate every time your care mix or income changes and shows you the delta.</p>
                    <Link to="/signup" className="mt-3 inline-flex items-center gap-1 text-sm bg-primary-k text-white rounded-lg px-5 py-2.5 hover:bg-[#091D33]">
                        Start free trial <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>
            )}
        </>
    );
}


/* ---------- headlines ---------- */

function PointHeadline({ result, onEdit, personaCopy }) {
    // The "hero_label" tier1 already contains the possessive framing
    // (participant → "Your ...", caregiver → "{name}'s ..."). We treat
    // the returned string as the FULL label, so we drop the old prefix.
    const label = personaCopy?.["ce2.results.hero_label"] || "estimated weekly contribution";
    return (
        <div className="bg-primary-k text-white rounded-2xl p-8" data-testid="ce-result-headline">
            <div className="text-xs uppercase tracking-[0.18em] text-white/70" data-testid="ce-result-hero-label">{label}</div>
            <div className="mt-2 flex items-baseline gap-2">
                <span className="font-heading text-6xl tabular-nums" data-testid="ce-result-weekly">{_fmt(result.contribution_weekly)}</span>
                <span className="text-white/80 text-lg">/ week</span>
            </div>
            <div className="mt-2 text-sm text-white/80 tabular-nums" data-testid="ce-result-annual">
                {_fmt(result.contribution_annual)} a year · {_fmt(result.contribution_quarterly)} a quarter
            </div>
            <div className="mt-4 text-sm text-white/85" data-testid="ce-result-govt-share">
                {(personaCopy?.["ce2.results.government_share"] || CE2_PERSONA_DEFAULTS["ce2.results.government_share"]).replace(/\.$/, "")}: the Australian Government pays <span className="font-semibold" data-testid="ce-result-govt-annual">{_fmt(result.government_share_annual)}</span> a year, that is <span className="tabular-nums font-semibold">{result.government_share_percent?.toFixed(1)}%</span> of the total.
            </div>
            <button onClick={onEdit} className="mt-5 text-xs underline text-white/80 hover:text-white" data-testid="ce-edit-inputs">Edit my inputs</button>
        </div>
    );
}

function FeeExemptHeadline({ result, onEdit, personaCopy }) {
    void result;
    return (
        <div className="bg-sage text-white rounded-2xl p-8" data-testid="ce-fee-exempt-headline">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-white/85">
                <ShieldCheck className="h-4 w-4" /> Fee exempt
            </div>
            <h2 className="mt-2 font-heading text-4xl leading-tight" data-testid="ce-fee-exempt-hero">
                {personaCopy?.["ce2.results.fee_exempt_hero"] || CE2_PERSONA_DEFAULTS["ce2.results.fee_exempt_hero"]}
            </h2>
            <p className="mt-3 text-white/90 text-base leading-relaxed" data-testid="ce-fee-exempt-body">
                {personaCopy?.["ce2.results.fee_exempt_body"] || CE2_PERSONA_DEFAULTS["ce2.results.fee_exempt_body"]}
            </p>
            <button onClick={onEdit} className="mt-5 text-xs underline text-white/85 hover:text-white" data-testid="ce-edit-inputs">Edit my inputs</button>
        </div>
    );
}

function RangeHeadline({ result, onEdit, personaCopy }) {
    const label = personaCopy?.["ce2.results.hero_label"] || "estimated weekly contribution";
    return (
        <div className="bg-primary-k text-white rounded-2xl p-8" data-testid="ce-range-headline">
            <div className="text-xs uppercase tracking-[0.18em] text-white/70" data-testid="ce-result-hero-label">{label}</div>
            <div className="mt-2 flex items-baseline gap-3">
                <span className="font-heading text-5xl tabular-nums" data-testid="ce-range-min">{_fmt(result.range_min_weekly)}</span>
                <span className="text-white/70 text-2xl">to</span>
                <span className="font-heading text-5xl tabular-nums" data-testid="ce-range-max">{_fmt(result.range_max_weekly)}</span>
                <span className="text-white/80 text-lg">/ week</span>
            </div>
            <p className="mt-3 text-sm text-white/85 leading-relaxed">
                {result.range_anchors?.length > 0
                    ? `Because we don't yet know your final classification, the range spans Class 3, Class 5 and Class 8 outcomes.`
                    : `We showed a range because you haven't shared your financial details. Add them to see a single figure.`}
            </p>
            {result.range_anchors?.length > 0 && (
                <ul className="mt-4 space-y-1.5 text-sm text-white/90" data-testid="ce-range-anchors">
                    {result.range_anchors.map((a) => (
                        <li key={a.classification} className="flex items-center justify-between border-b border-white/10 pb-1.5 last:border-0" data-testid={`ce-range-anchor-${a.classification}`}>
                            <span>{a.label}</span>
                            <span className="tabular-nums font-medium">{_fmt(a.weekly)} / wk</span>
                        </li>
                    ))}
                </ul>
            )}
            <button onClick={onEdit} className="mt-5 text-xs underline text-white/85 hover:text-white" data-testid="ce-edit-inputs">Edit my inputs</button>
        </div>
    );
}


/* ---------- section 2: government share hero bar ---------- */

function GovernmentShareBar({ result, personaCopy }) {
    void personaCopy;
    const govtPct = Math.max(0, Math.min(100, result.government_share_percent || 0));
    const youPct = 100 - govtPct;
    const data = [
        { name: "Government", value: govtPct, color: "#425F47" },
        { name: "You", value: youPct, color: "#A5512B" },
    ];
    return (
        <div className="rounded-2xl p-6 shadow-sm text-white" style={{ backgroundColor: "#0E4D52" }} data-testid="ce-govt-share-bar">
            <div className="text-xs uppercase tracking-[0.16em] text-white/70">Who pays what</div>
            <div className="mt-3 flex flex-col sm:flex-row items-center gap-6">
                <div className="relative h-[150px] w-[150px] flex-none" role="img"
                     aria-label={`Government pays ${govtPct.toFixed(1)}%, you pay ${youPct.toFixed(1)}%`}>
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={data} dataKey="value" innerRadius={52} outerRadius={72} startAngle={90} endAngle={-270} stroke="none" paddingAngle={2}>
                                {data.map((d) => <Cell key={d.name} fill={d.color} />)}
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-heading text-3xl text-white tabular-nums leading-none">{govtPct.toFixed(0)}%</span>
                        <span className="text-[10px] uppercase tracking-wider text-white/70 mt-0.5">funded</span>
                    </div>
                </div>
                <div className="flex-1 w-full space-y-3">
                    <div className="flex items-center justify-between gap-3 rounded-lg p-3.5" style={{ backgroundColor: "rgba(94,126,99,0.9)" }} data-testid="ce-govt-share-govt">
                        <span className="text-sm text-white inline-flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full bg-white/90" /> Government pays</span>
                        <span className="text-white font-bold tabular-nums">{_fmt(result.government_share_annual)}<span className="text-xs text-white/70 font-normal"> / yr</span></span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-lg p-3.5" style={{ backgroundColor: "rgba(165,81,43,0.92)" }} data-testid="ce-govt-share-you">
                        <span className="text-sm text-white inline-flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full bg-white/90" /> You pay</span>
                        <span className="text-white font-bold tabular-nums">{_fmt(result.contribution_annual)}<span className="text-xs text-white/70 font-normal"> / yr</span></span>
                    </div>
                </div>
            </div>
        </div>
    );
}


/* ---------- section 3: rate breakdown prose ---------- */

function RateBreakdown({ result, form }) {
    const bandInd = result.independence_rate?.toFixed(2);
    const bandEv = result.everyday_rate?.toFixed(2);
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6 space-y-3" data-testid="ce-rate-breakdown">
            <div className="text-xs uppercase tracking-wider text-muted-k">Your rates by service type</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <RateCard label="Clinical care" rate={0} note="Always free for participants" tone="sage" testId="ce-rate-clinical" />
                <RateCard label="Independence" rate={bandInd} note="Personal care, meals" tone="teal" testId="ce-rate-independence" />
                <RateCard label="Everyday Living" rate={bandEv} note="Cleaning, transport, gardening" tone="clay" testId="ce-rate-everyday" />
            </div>
            <p className="text-sm text-muted-k leading-relaxed" data-testid="ce-rate-prose">
                {result.is_no_worse_off
                    ? "You are on the no-worse-off track: rates are capped at 25%. Clinical care is always free."
                    : `Independence services cost you ${bandInd}%, Everyday Living ${bandEv}%. Clinical care is always free.`}
            </p>
        </div>
    );
}

function RateCard({ label, rate, note, tone = "teal", testId }) {
    const val = Number(rate) || 0;
    const pct = Math.max(0, Math.min(100, (val / 25) * 100)); // 25% is the max contribution rate
    const bar = { teal: "#0E4D52", clay: "#A5512B", sage: "#425F47" }[tone];
    return (
        <div className={`rounded-xl border p-4 item-${tone}`} data-testid={testId}>
            <div className="text-[11px] uppercase tracking-wider text-muted-k">{label}</div>
            <div className="mt-1 font-heading text-3xl text-primary-k tabular-nums leading-none">{val === 0 ? "0%" : `${rate}%`}</div>
            <div className="mt-2 h-2 w-full rounded-full bg-primary-k/10 overflow-hidden" role="img" aria-label={`${label} contribution ${val}%`}>
                <div className="h-full rounded-full" style={{ width: `${val === 0 ? 100 : pct}%`, backgroundColor: val === 0 ? "#425F47" : bar }} />
            </div>
            <div className="text-xs text-muted-k mt-2 leading-tight">{note}</div>
        </div>
    );
}


/* ---------- section 3b: budget summary by service category ---------- */

const CAT_TONE = {
    clinical: { bar: "#425F47", soft: "#EEF3EE", label: "Clinical care", note: "Nursing, physio, allied health" },
    independence: { bar: "#0E4D52", soft: "#E9F2F2", label: "Independence", note: "Personal care, meals, transport" },
    everyday: { bar: "#A5512B", soft: "#FBEEE7", label: "Everyday living", note: "Cleaning, gardening, shopping" },
};

function BudgetBreakdown({ result }) {
    const [period, setPeriod] = useState("quarterly");
    const rows = result.category_breakdown || [];
    const key = period === "monthly" ? null : period; // monthly derived from annual/12
    const pick = (r, field) => (period === "monthly" ? (r[`${field}_annual`] || 0) / 12 : r[`${field}_${key}`] || 0);
    const totalBudget = rows.reduce((s, r) => s + pick(r, "budget"), 0);
    const totalYou = rows.reduce((s, r) => s + pick(r, "you"), 0);
    const totalGovt = rows.reduce((s, r) => s + pick(r, "govt"), 0);
    const perLabel = period === "monthly" ? "a month" : "a quarter";

    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6 space-y-4" data-testid="ce-budget-breakdown">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                    <div className="text-xs uppercase tracking-wider text-muted-k">Where your budget goes</div>
                    <p className="text-sm text-muted-k mt-0.5">How your Support at Home budget splits, and who pays for each part.</p>
                </div>
                <div className="inline-flex rounded-full border border-kindred p-0.5 bg-surface-2" data-testid="ce-budget-period">
                    {["quarterly", "monthly"].map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setPeriod(p)}
                            data-testid={`ce-budget-period-${p}`}
                            className={`px-4 py-1.5 rounded-full text-xs font-medium capitalize transition-colors ${period === p ? "bg-primary-k text-white" : "text-primary-k"}`}
                        >
                            {p}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-3">
                {rows.map((r) => {
                    const tone = CAT_TONE[r.key] || CAT_TONE.independence;
                    const budget = pick(r, "budget");
                    const you = pick(r, "you");
                    const govt = pick(r, "govt");
                    const youPct = budget > 0 ? Math.min(100, (you / budget) * 100) : 0;
                    return (
                        <div key={r.key} className="rounded-xl border border-kindred p-4" style={{ backgroundColor: tone.soft }} data-testid={`ce-budget-row-${r.key}`}>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="font-medium text-primary-k">{tone.label}</div>
                                    <div className="text-xs text-muted-k">{tone.note}</div>
                                </div>
                                <div className="text-right">
                                    <div className="font-heading text-lg text-primary-k tabular-nums leading-none">{formatAUD2(budget)}</div>
                                    <div className="text-[11px] text-muted-k">in your budget {perLabel}</div>
                                </div>
                            </div>
                            {/* who-pays bar */}
                            <div className="mt-3 h-2.5 w-full rounded-full overflow-hidden flex" role="img" aria-label={`${tone.label}: you pay ${formatAUD2(you)}, government pays ${formatAUD2(govt)}`}>
                                <div className="h-full" style={{ width: `${youPct}%`, backgroundColor: tone.bar }} />
                                <div className="h-full flex-1" style={{ backgroundColor: "rgba(66,95,71,0.25)" }} />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-xs">
                                <span className="text-primary-k"><span className="font-semibold tabular-nums">{formatAUD2(you)}</span> you {r.rate_pct > 0 ? `(${r.rate_pct}%)` : "(free)"}</span>
                                <span className="text-muted-k"><span className="font-semibold tabular-nums">{formatAUD2(govt)}</span> government</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Totals */}
            <div className="rounded-xl bg-primary-k text-white p-4 grid grid-cols-3 gap-2" data-testid="ce-budget-totals">
                <div>
                    <div className="text-[11px] uppercase tracking-wider text-white/70">Total budget</div>
                    <div className="font-heading text-xl tabular-nums" data-testid="ce-budget-total">{formatAUD2(totalBudget)}</div>
                </div>
                <div>
                    <div className="text-[11px] uppercase tracking-wider text-white/70">You pay</div>
                    <div className="font-heading text-xl tabular-nums" data-testid="ce-budget-you">{formatAUD2(totalYou)}</div>
                </div>
                <div>
                    <div className="text-[11px] uppercase tracking-wider text-white/70">Government pays</div>
                    <div className="font-heading text-xl tabular-nums" data-testid="ce-budget-govt">{formatAUD2(totalGovt)}</div>
                </div>
            </div>
            <p className="text-xs text-muted-k leading-relaxed">
                Based on your Support at Home classification budget split across a sample service mix. Your provider sets actual prices, so your real amounts may differ. Clinical care is always fully funded.
            </p>
        </div>
    );
}


/* ---------- section 4: safety net ---------- */
function SafetyNetPanel({ result }) {
    if (!result.applicable_lifetime_cap) return null;
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6" data-testid="ce-safety-net">
            <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 mt-0.5 text-sage" />
                <div>
                    <div className="text-primary-k font-medium">Your lifetime cap: {_fmt(result.applicable_lifetime_cap)}</div>
                    <p className="text-sm text-muted-k mt-1 leading-relaxed">
                        {"This is the total amount you'll ever pay for the Independence and Everyday Living components of Support at Home. Once you've contributed this much across your lifetime, you pay nothing further, regardless of how long you continue receiving services. Clinical care never counts towards this cap."}
                    </p>
                </div>
            </div>
        </div>
    );
}


/* ---------- section 6: what-if ---------- */

function WhatIfPanel({ result, form }) {
    // Simple three "what if" comparisons rendered client-side so caregivers
    // can eyeball the sensitivity. The engine has already computed the "as-is"
    // figure; this section flags the three levers that most caregivers ask about.
    const scenarios = useMemo(() => buildScenarios(result, form), [result, form]);
    if (!scenarios.length) return null;
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6" data-testid="ce-what-if">
            <div className="text-xs uppercase tracking-wider text-muted-k">What if…</div>
            <ul className="mt-3 space-y-3">
                {scenarios.map((s, i) => (
                    <li key={i} className="border-b border-kindred pb-3 last:border-0" data-testid={`ce-what-if-${i}`}>
                        <div className="text-primary-k text-sm">{s.headline}</div>
                        <div className="text-xs text-muted-k mt-0.5">{s.body}</div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function buildScenarios(result, form) {
    const out = [];
    if (result.contribution_weekly > 0 && form.pension_status !== "full_pension") {
        out.push({
            headline: "…you were on the Full Age Pension?",
            body: "You'd pay 5% on Independence and 17.5% on Everyday Living, which almost always works out to less than your current rates.",
        });
    }
    if (result.contribution_weekly > 5) {
        out.push({
            headline: "…you reduced your Everyday Living use?",
            body: `Everyday Living carries the highest participant rate (${result.everyday_rate?.toFixed(1)}%). Shifting some of your budget from cleaning or transport into Clinical care lowers your weekly contribution without cutting your total funding.`,
        });
    }
    if (result.applicable_lifetime_cap) {
        const yearsToCap = result.applicable_lifetime_cap / Math.max(1, result.contribution_annual || 1);
        if (isFinite(yearsToCap) && yearsToCap > 0) {
            out.push({
                headline: "…you kept paying at this rate for a long time?",
                body: `You'd hit your lifetime cap of ${formatAUD2(result.applicable_lifetime_cap)} in about ${yearsToCap.toFixed(1)} years, after which you pay nothing further for Independence and Everyday Living services.`,
            });
        }
    }
    return out.slice(0, 3);
}


/* ---------- section 7: also worth knowing ---------- */

function AlsoWorthKnowing({ result }) {
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6" data-testid="ce-also-worth-knowing">
            <div className="flex items-start gap-3">
                <LifeBuoy className="h-5 w-5 mt-0.5 text-clay" />
                <div>
                    <div className="text-primary-k font-medium">Also worth knowing</div>
                    <ul className="mt-2 space-y-2 text-sm text-primary-k">
                        <li className="leading-relaxed">
                            <strong>Financial hardship.</strong> If paying your contribution would cause you serious financial difficulty, you can apply to Services Australia for a hardship reduction.{" "}
                            <a href="https://www.servicesaustralia.gov.au/financial-hardship-for-people-getting-aged-care" target="_blank" rel="noopener noreferrer" className="text-primary-k underline" data-testid="ce-hardship-link">Read the criteria on Services Australia.</a>
                        </li>
                        <li className="leading-relaxed">
                            <strong>Reassessment.</strong>{" If your care needs change, your classification can be reassessed at any time. Wayly's Aged Care Letters & Follow-ups tool can draft the request for you. "}
                            <Link to="/ai-tools/letters-and-follow-ups" className="text-primary-k underline">{"Open Aged Care Letters & Follow-ups"}</Link>
                        </li>
                        {result.show_hcp_comparison === "always" && !result.hcp_comparison && (
                            <li className="leading-relaxed" data-testid="ce-hcp-comparison-hint">
                                <strong>{"Compared to your Home Care Package,"}</strong>{" Support at Home changes both how the government funds your care and what you pay."}
                            </li>
                        )}
                        <li className="leading-relaxed text-muted-k text-xs">
                            This is a plain-English estimate for your household planning. Your final rate is set by Services Australia based on your assessed income and assets.
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
}


/* ---------- section 8: how this was calculated ---------- */

function HowThisWasCalculated({ result, form, constants }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6" data-testid="ce-how-calculated">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="w-full flex items-center justify-between text-left"
                data-testid="ce-how-calculated-toggle"
            >
                <div>
                    <div className="text-xs uppercase tracking-wider text-muted-k">Show working</div>
                    <div className="text-primary-k font-medium">How this was calculated</div>
                </div>
                {open ? <ChevronUp className="h-4 w-4 text-muted-k" /> : <ChevronDown className="h-4 w-4 text-muted-k" />}
            </button>
            {open && (
                <div className="mt-4 space-y-4 text-sm text-primary-k leading-relaxed">
                    <div>
                        <div className="text-xs uppercase tracking-wider text-muted-k">Formula</div>
                        <ol className="mt-1 ml-5 list-decimal text-xs space-y-0.5">
                            <li>Income reduction = (your assessable income − income-free area) × 50%.</li>
                            <li>Asset reduction = (your assessable assets − assets-free area) × 7.8%.</li>
                            <li>Max reduction = (income limit − income-free area) × 50%.</li>
                            <li>Input rate = max(income, asset reduction) ÷ max reduction × 100.</li>
                            <li>Independence rate = input rate × 0.45 + 5%.</li>
                            <li>Everyday rate = input rate × 0.625 + 17.5%.</li>
                        </ol>
                    </div>

                    {result.source_citations?.length > 0 && (
                        <div>
                            <div className="text-xs uppercase tracking-wider text-muted-k">Constants used</div>
                            <ul className="mt-1 space-y-1">
                                {result.source_citations.map((c) => (
                                    <li key={c.key} className="text-xs" data-testid={`ce-citation-${c.key}`}>
                                        <span className="text-primary-k">{c.label}: </span>
                                        <span className="tabular-nums font-medium">{c.value}</span>
                                        {c.source_url && (
                                            <>
                                                {" · "}
                                                <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="text-muted-k hover:text-primary-k underline">source</a>
                                            </>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="text-xs text-muted-k italic leading-relaxed">
                        {"Personal care is assumed to be 40% of your Independence spend, other Independence services the remaining 60%. This is Wayly's estimate, not a published Department of Health figure."}
                    </div>
                </div>
            )}
        </div>
    );
}


/* ---------- workstream L: HCP comparison ---------- */

function HcpComparisonPanel({ result }) {
    const mode = result.show_hcp_comparison;
    const [open, setOpen] = useState(mode === "always");
    if (mode === "never" || !result.hcp_comparison) return null;
    const hcp = result.hcp_comparison;
    const delta = hcp.delta_weekly || 0;
    const sahCheaper = hcp.is_sah_cheaper;
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-6" data-testid="ce-hcp-comparison">
            <button
                type="button"
                onClick={() => mode === "toggle" && setOpen((o) => !o)}
                className={`w-full flex items-start justify-between gap-3 text-left ${mode === "toggle" ? "cursor-pointer" : ""}`}
                data-testid="ce-hcp-comparison-toggle"
            >
                <div className="flex items-start gap-3">
                    <TrendingUp className="h-5 w-5 mt-0.5 text-clay flex-shrink-0" />
                    <div>
                        <div className="text-xs uppercase tracking-wider text-muted-k">Compared to your Home Care Package</div>
                        <div className="text-primary-k font-medium mt-0.5">Level {hcp.hcp_level} · September 2025 fees</div>
                    </div>
                </div>
                {mode === "toggle" && (open ? <ChevronUp className="h-4 w-4 text-muted-k" /> : <ChevronDown className="h-4 w-4 text-muted-k" />)}
            </button>
            {open && (
                <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                        <HcpCell label="HCP would-be" weekly={hcp.hcp_weekly} annual={hcp.hcp_annual} testId="ce-hcp-would-be" />
                        <HcpCell label="Support at Home" weekly={hcp.sah_weekly} annual={hcp.sah_annual} testId="ce-hcp-sah" highlight />
                        <HcpCell
                            label={sahCheaper ? "Saving under SAH" : "More under SAH"}
                            weekly={Math.abs(delta)}
                            annual={Math.abs(hcp.delta_annual || 0)}
                            testId="ce-hcp-delta"
                            tone={sahCheaper ? "sage" : "clay"}
                        />
                    </div>
                    <p className="text-xs text-muted-k leading-relaxed">
                        {"HCP figures use the last-indexation (September 2025) fees for a Level "}{hcp.hcp_level}{" package: Basic Daily Fee "}
                        <strong className="tabular-nums">{_fmt(hcp.basic_daily_fee_daily)}</strong>{" per day plus Income-Tested Care Fee "}
                        <strong className="tabular-nums">{_fmt(hcp.itcf_daily)}</strong>{" per day. Support at Home replaced HCP on 1 November 2025."}
                    </p>
                </div>
            )}
        </div>
    );
}

function HcpCell({ label, weekly, annual, testId, highlight = false, tone }) {
    const bg = tone === "sage" ? "bg-sage/10 border-sage/40" : tone === "clay" ? "bg-clay/10 border-clay/40" : highlight ? "bg-primary-k/5 border-primary-k/25" : "bg-surface-2 border-kindred";
    const labelColor = tone === "sage" ? "text-sage" : tone === "clay" ? "text-clay" : "text-muted-k";
    return (
        <div className={`rounded-lg border p-3 ${bg}`} data-testid={testId}>
            <div className={`text-xs uppercase tracking-wider ${labelColor}`}>{label}</div>
            <div className="mt-1 font-heading text-xl text-primary-k tabular-nums">{_fmt(weekly)}</div>
            <div className="text-xs text-muted-k tabular-nums">{_fmt(annual)} / yr</div>
        </div>
    );
}


/* ---------- workstream I: PDF download ---------- */

function PdfDownloadButton({ form, personName }) {
    const [phase, setPhase] = useState("idle");
    const [error, setError] = useState(null);
    const [currentStep, setCurrentStep] = useState(0);
    const useUxfArtifact = isEnabled("uxf_v3.artifacts");

    const download = async () => {
        setPhase("generating"); setError(null); setCurrentStep(0);
        try {
            const payload = buildPayload(form);
            // Announce phase progression so ArtifactGeneration reflects
            // what's actually happening on the wire.
            const bump = setInterval(() => setCurrentStep((s) => Math.min(s + 1, 1)), 400);
            const res = await api.post(CE2_PDF_ENDPOINT, payload, { responseType: "blob" });
            clearInterval(bump);
            const blob = new Blob([res.data], { type: "application/pdf" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const safe = (personName || form?.person_name || "wayly").replace(/[^a-z0-9]+/gi, "_").slice(0, 40);
            a.download = `${safe || "wayly"}_contribution_estimate.pdf`;
            document.body.appendChild(a); a.click(); a.remove();
            URL.revokeObjectURL(url);
            setCurrentStep(1);
            setPhase("ready");
        } catch (e) {
            setError("Could not download the PDF. Try again in a moment.");
            setPhase("failed");
        }
    };
    // Legacy button (behind uxf_v3.artifacts flag), kept unchanged when the flag is off.
    if (!useUxfArtifact) {
        return (
            <div className="bg-surface border border-kindred rounded-2xl p-5 flex items-center justify-between gap-3 flex-wrap" data-testid="ce-pdf-block">
                <div>
                    <div className="text-primary-k font-medium">Take this with you</div>
                    <div className="text-xs text-muted-k mt-0.5">A one-page PDF you can share with your case manager or a financial adviser.</div>
                    {error && <div className="mt-2 text-xs text-terracotta" data-testid="ce-pdf-error">{error}</div>}
                </div>
                <button
                    type="button"
                    onClick={download}
                    disabled={phase === "generating"}
                    data-testid="ce-pdf-download"
                    className="inline-flex items-center gap-2 rounded-full bg-primary-k text-white px-4 py-2 text-sm hover:bg-[#091D33] disabled:opacity-60"
                >
                    {phase === "generating" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                    {phase === "generating" ? "Preparing PDF…" : "Download PDF"}
                </button>
            </div>
        );
    }
    // UXF-1 v3 ArtifactGeneration wrapping.
    return (
        <div className="bg-surface border border-kindred rounded-2xl p-5 space-y-3" data-testid="ce-pdf-block">
            <div>
                <div className="text-primary-k font-medium">Take this with you</div>
                <div className="text-xs text-muted-k mt-0.5">A one-page PDF you can share with your case manager or a financial adviser.</div>
            </div>
            {phase === "idle" ? (
                <button
                    type="button"
                    onClick={download}
                    data-testid="ce-pdf-download"
                    className="inline-flex items-center gap-2 rounded-full bg-primary-k text-white px-4 py-2 text-sm hover:bg-[#091D33]"
                >
                    <FileDown className="h-4 w-4" />
                    Download PDF
                </button>
            ) : (
                <ArtifactGeneration
                    family="ce2"
                    phase={phase}
                    currentStep={currentStep}
                    onDownload={() => { setPhase("idle"); download(); }}
                    error={error}
                    onRetry={download}
                    testId="ce-pdf-artifact"
                />
            )}
        </div>
    );
}


/* ---------- primitives ---------- */

const CE_TONES = {
    plain: "bg-surface border-kindred",
    teal: "bg-surface border-kindred border-l-[3px] border-l-[#0E4D52]/70",
    sage: "bg-surface border-kindred border-l-[3px] border-l-sage/70",
    gold: "bg-surface border-kindred border-l-[3px] border-l-gold",
    clay: "bg-surface border-kindred border-l-[3px] border-l-clay/70",
};

function FieldRow({ label, children, testId, tone = "plain" }) {
    return (
        <label className={`block rounded-xl border p-4 ${CE_TONES[tone] || CE_TONES.plain}`} data-testid={testId}>
            <span className="text-sm text-primary-k font-semibold first-letter:uppercase">{label}</span>
            <div className="mt-2">{children}</div>
        </label>
    );
}

function RadioTile({ checked, onClick, label, sub, testId, compact = false }) {
    return (
        <button
            type="button" onClick={onClick} data-testid={testId}
            aria-checked={checked} role="radio"
            className={`w-full text-left rounded-lg border p-3 transition-colors ${
                checked ? "border-primary-k bg-surface-2" : "border-kindred hover:bg-surface-2"
            }`}
        >
            <div className={`flex items-start gap-2 ${compact ? "" : ""}`}>
                <span className={`mt-1 h-3 w-3 rounded-full border flex-shrink-0 ${checked ? "bg-primary-k border-primary-k" : "border-muted-k"}`} />
                <span>
                    <span className="text-primary-k text-sm font-medium block">{label}</span>
                    {sub && <span className="text-xs text-muted-k block mt-0.5">{sub}</span>}
                </span>
            </div>
        </button>
    );
}

function PillButton({ active, onClick, children, testId }) {
    return (
        <button
            type="button" onClick={onClick} data-testid={testId}
            className={`px-4 py-2 rounded-full text-sm border transition-colors ${
                active ? "bg-primary-k text-white border-primary-k" : "border-kindred text-primary-k hover:border-primary-k"
            }`}
        >
            {children}
        </button>
    );
}
