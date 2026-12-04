import React, { useEffect, useRef, useState } from "react";
import useScrollToResult from "@/hooks/useScrollToResult";
import { trackToolComplete } from "@/lib/metaPixel";
import { ga4Track, decoderInputMethod } from "@/lib/ga4";
import { Link, useSearchParams } from "react-router-dom";
import AboutBackLink from "@/components/AboutBackLink";
import MarketingHeader from "@/components/MarketingHeader";
import Footer from "@/components/Footer";
import ToolRelatedLinks from "@/components/ToolRelatedLinks";
import ToolExplainer from "@/components/ToolExplainer";
import ContextualHelp from "@/components/ContextualHelp";
import ToolHero from "@/components/ToolHero";
import { api } from "@/lib/api";
import { Upload, Loader2, AlertTriangle, ArrowRight, Sparkles, Clock, FileText, FileType2, Image as ImageIcon, ChevronDown, HelpCircle, BookOpen, PlayCircle } from "lucide-react";
import EmailResultButton from "@/components/EmailResultButton";
import { useAuth } from "@/context/AuthContext";
import { ScreenshotStatement, BrowserFrame } from "@/components/Screenshots";
import DecoderResultView from "@/components/DecoderResultView";
import DecoderProgress from "@/components/DecoderProgress";
import AIAccuracyBanner, { TOOL_DISCLAIMERS } from "@/components/AIAccuracyBanner";
import ProfileInlinePrompts from "@/components/ProfileInlinePrompts";
import AcceptedFormatsPanel from "@/components/AcceptedFormatsPanel";
import PhotoTipsAccordion from "@/components/PhotoTipsAccordion";
import DecoderSampleResult from "@/components/DecoderSampleResult";

import FilePreviewPanel from "@/components/FilePreviewPanel";
import ReportIssueButton from "@/components/ReportIssueButton";
import UploadGuardNotice from "@/components/UploadGuardNotice";
import { usePlanState } from "@/hooks/usePlanState";
import { ToolSummary } from "@/components/ToolShell";
import SmartAISummary from "@/components/SmartAISummary";
import { buildServiceContext } from "@/lib/summaryContext";
import StatementInsightGraphics from "@/components/StatementInsightGraphics";
import StatementAskWayly from "@/components/statements/StatementAskWayly";
import StatementRightsPanel from "@/components/statements/StatementRightsPanel";
import { useNavigate } from "react-router-dom";
import { useParticipants } from "@/context/ParticipantsContext";

import SeoHead, { softwareApplicationLd, howToLd, faqLd, breadcrumbLd } from "@/seo/SeoHead";
import { SEO } from "@/seo/pageConfig";
import { AutomatedDecisionDisclosure, isEnabled } from "@/uxf";
import { TOOL_COUNT } from "@/config/toolRegistry";

// "How to use the Statement Decoder" walkthrough video (public asset, plays for
// everyone, authenticated or not, on both web and mobile).
const HOW_TO_VIDEO_URL = "https://customer-assets-eiarnc6j.emergentagent.net/job_8d74dc1c-0092-4bc2-8a55-b38254dd7592/artifacts/fb62f81a34118d7b_How%20to%20Use%20Statement%20Decoder%20Final_Video.mp4";

// Clearly-fictional sample used by the "Try it with an example statement"
// button so a visitor without their own statement can still see the tool work.
// Built from INDEX-1 (Schedule of Subsidies and Supplements): a Level 4
// participant, all services as Clinical Supports with $0 participant
// contribution (no means-tested figures), personal care dated after
// 01/10/2026 so the "now funded as Clinical Care" note shows, and no GST
// lines, so the decoder reconciles it to a clean, calm result.
// KEEP BYTE-FOR-BYTE IN SYNC with _OFFICIAL_SAMPLE_STATEMENT in
// backend/server.py (the example-decode free/unlimited exemption matches on it).
const SAMPLE_STATEMENT = `Sunrise Home Care Pty Ltd
Support at Home monthly statement (example, not real data)
Participant: Jane Sample (full Age Pension)
Classification level: Level 4
Statement period: 01/10/2026 to 31/10/2026
Quarterly budget (Level 4): $7,632.04
Total available this quarter: $7,632.04
Services delivered this month (all Clinical Supports, $0 participant contribution)
02/10/2026  Personal care (showering)   1.0 hr   $85.00    Contribution $0.00
09/10/2026  Personal care (showering)   1.0 hr   $85.00    Contribution $0.00
16/10/2026  Personal care (showering)   1.0 hr   $85.00    Contribution $0.00
23/10/2026  Personal care (showering)   1.0 hr   $85.00    Contribution $0.00
07/10/2026  Nursing visit (wound care)  1.0 hr   $120.00   Contribution $0.00
21/10/2026  Nursing visit (wound care)  1.0 hr   $120.00   Contribution $0.00
14/10/2026  Physiotherapy               1.0 hr   $150.00   Contribution $0.00
28/10/2026  Occupational therapy        1.0 hr   $160.00   Contribution $0.00
Total cost of services: $890.00
Government funded: $890.00
Participant contribution: $0.00
Spent this quarter to date: $890.00
Remaining this quarter: $6,742.04
Lifetime contributions to date: $0.00`;

const _toolJsonLd = (cfg) => {
    const blocks = [softwareApplicationLd({
        name: cfg.toolName,
        description: cfg.toolDesc,
        url: `https://wayly.com.au${cfg.path}`,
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

export default function StatementDecoderTool() {
    const { user } = useAuth();
    const plan = usePlanState();
    const isPaidUser = plan.isPaid || plan.isTrialing;  // both hide the free-decode gate + upgrade CTAs
    const [mode, setMode] = useState("text");  // "text" | "file"
    const [text, setText] = useState("");
    const [isExample, setIsExample] = useState(false);
    const [file, setFile] = useState(null);
    const [active, setActive] = useState(false);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [guard, setGuard] = useState(null);
    const [error, setError] = useState(null);
    const [limitInfo, setLimitInfo] = useState(null); // { reset_at, period_month }
    const [usage, setUsage] = useState(null); // { allowed, used_count, remaining, reset_at }
    const [countdown, setCountdown] = useState("");
    const resultRef = useScrollToResult(Boolean(result));
    // Meta Pixel: fire ToolComplete once when a result is shown (no params, no user data).
    const toolCompleteRef = useRef(false);
    useEffect(() => {
        if (result && !toolCompleteRef.current) { toolCompleteRef.current = true; trackToolComplete(); }
        else if (!result) { toolCompleteRef.current = false; }
    }, [result]);
    const fileRef = useRef(null);
    const navigate = useNavigate();
    const { active: activeParticipant } = useParticipants();
    // CONV-1 D: a logged-in Free member's decode is kept in their account.
    const isFreeTier = !!user && !isPaidUser;
    const [savedToAccount, setSavedToAccount] = useState(false);
    const [searchParams] = useSearchParams();
    const restoreRef = useRef(false);
    useEffect(() => {
        const rid = searchParams.get("r");
        if (!rid || restoreRef.current) return;
        restoreRef.current = true;
        api.get(`/me/free-results/${rid}`)
            .then(({ data }) => { if (data?.result) { setResult(data.result); setActive(true); } })
            .catch(() => { /* saved result gone / not yours */ });
    }, [searchParams]);

    // Draft a real, pre-filled letter from a single decoder anomaly.
    const draftLetterFromAnomaly = async (a) => {
        const { data } = await api.post("/care-plans/letter-from-finding", {
            finding: {
                title: a.headline || a.title,
                detail: a.detail,
                suggested_question: a.suggested_action,
                addressee_primary: "provider",
            },
            addressee: "provider",
            provider_name: result?.summary?.provider || result?.provider_name || null,
            participant_id: activeParticipant?.id || null,
            source_tool: "statement-decoder",
        });
        if (data?.editor_path) navigate(data.editor_path);
        else if (data?.entry_id) navigate(`/tools/letters-and-follow-ups/${data.entry_id}`);
    };

    // Blocker Letters Bundle: one email to the provider covering all blockers.
    const draftAllBlockers = async (blockers) => {
        const findings = (blockers || []).map((a) => ({
            title: a.headline || a.title, detail: a.detail, citation_source: a.evidence || a.citation_source,
            rule_id: a.rule, severity: a.severity, suggested_question: a.suggested_action,
        }));
        const { data } = await api.post("/care-plans/letter-from-findings", {
            findings, addressee: "provider",
            provider_name: result?.summary?.provider || result?.provider_name || null,
            participant_id: activeParticipant?.id || null,
            source_tool: "statement-decoder",
        });
        if (data?.editor_path) navigate(data.editor_path);
        else if (data?.entry_id) navigate(`/tools/letters-and-follow-ups/${data.entry_id}`);
    };

    // Fetch monthly usage counter on mount (server-side fingerprint or user_id)
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const { data } = await api.get("/free-tool/usage?tool=STATEMENT_DECODER");
                if (alive) setUsage(data);
            } catch { /* ignore */ }
        })();
        return () => { alive = false; };
    }, []);

    // Countdown ticker for the monthly limit gate
    useEffect(() => {
        if (!limitInfo?.reset_at) return;
        const tick = () => {
            const ms = new Date(limitInfo.reset_at).getTime() - Date.now();
            if (ms <= 0) { setCountdown("Available now"); return; }
            const d = Math.floor(ms / 86_400_000);
            const h = Math.floor((ms % 86_400_000) / 3_600_000);
            setCountdown(d > 0 ? `${d}d ${h}h` : `${h}h`);
        };
        tick();
        const id = setInterval(tick, 60_000);
        return () => clearInterval(id);
    }, [limitInfo]);

    const submit = async (overrideText) => {
        const exampleText = typeof overrideText === "string" ? overrideText : null;
        const _isSample = exampleText !== null;
        const _inputMethod = _isSample ? "sample" : (mode === "file" ? "upload" : "paste");
        const _runId = `dtool-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        let _started = false;
        setError(null);
        setResult(null);
        setGuard(null);
        setLimitInfo(null);
        setLoading(true);
        try {
            let initial;
            // POST with retry on transient ingress errors (502/503/504/network).
            let postAttempt = 0;
             
            while (true) {
                try {
                    if (exampleText === null && mode === "file" && file) {
                        const fd = new FormData();
                        fd.append("file", file);
                        ({ data: initial } = await api.post("/public/decode-statement", fd, { headers: { "Content-Type": "multipart/form-data" }, timeout: 90_000 }));
                    } else {
                        ({ data: initial } = await api.post("/public/decode-statement-text", { text: exampleText !== null ? exampleText : text, example: exampleText !== null }, { timeout: 90_000 }));
                    }
                    break;
                } catch (postErr) {
                    const code = postErr?.response?.status;
                    const isTransient = !code || code === 502 || code === 503 || code === 504;
                    if (isTransient && postAttempt < 2) {
                        postAttempt += 1;
                        await new Promise((r) => setTimeout(r, 3000 * postAttempt));
                        continue;
                    }
                    throw postErr;
                }
            }
            // UPLOAD-GUARD-1 (STRICT): block unless clearly a Support at Home
            // statement, so no decoded numbers are ever shown for a wrong file.
            if (initial.upload_guard) { setGuard(initial.upload_guard); return; }
            // Abuse-flag short-circuit (no job)
            if (initial.abuse_flag) {
                setResult(initial);
                return;
            }
            const jobId = initial.job_id;
            if (!jobId) {
                setResult(initial);
                try {
                    ga4Track.decoderStarted(_runId, { input_method: _inputMethod, is_sample: _isSample, surface: "tool", authenticated: !!user });
                    ga4Track.decoderCompleted(_runId, { input_method: _isSample ? "sample" : (decoderInputMethod(initial?.input_method) || _inputMethod), is_sample: _isSample, surface: "tool", authenticated: !!user });
                } catch (_) { /* analytics best-effort */ }
                return;
            }
            // Server accepted the statement, decoding has actually begun.
            _started = true;
            try { ga4Track.decoderStarted(_runId, { input_method: _inputMethod, is_sample: _isSample, surface: "tool", authenticated: !!user }); } catch (_) { /* analytics best-effort */ }
            // Poll for job completion, the decode pipeline takes ~45-70s.
            // Transient 502/503/504s and network blips at the K8s ingress are
            // tolerated, we keep polling until we either see status=done/error
            // or hit the deadline.
            const deadline = Date.now() + 180_000; // 3-minute cap
            let final = null;
            while (Date.now() < deadline) {
                await new Promise((r) => setTimeout(r, 2000));
                let status;
                try {
                    ({ data: status } = await api.get(`/public/decode-job/${jobId}`));
                } catch (pollErr) {
                    const code = pollErr?.response?.status;
                    if (code === 404) { throw new Error("Decode job expired. Please try again."); }
                    // 502/503/504 from ingress, axios timeout, or network blip, retry
                    continue;
                }
                if (status.status === "done") { final = status.result; break; }
                if (status.status === "error") { throw new Error(status.error || "Decode failed."); }
            }
            if (!final) throw new Error("Decode timed out. Please try again with a shorter statement.");
            if (initial.redaction_notice) {
                final.redaction_notice = initial.redaction_notice;
                final.redaction_count = initial.redaction_count;
            }
            // abuse_flag (if any) is now inside the polled result; setResult passes through.
            setResult(final);
            if (isFreeTier && !_isSample && final && !final.abuse_flag) {
                try {
                    await api.post("/me/free-results/save", {
                        type: "statement",
                        result: final,
                        title: final?.summary?.provider || final?.provider_name || "Statement explained",
                        subtitle: null,
                    });
                    setSavedToAccount(true);
                } catch (_) { /* saving is best-effort */ }
            }
            try {
                ga4Track.decoderCompleted(_runId, {
                    input_method: _isSample ? "sample" : (decoderInputMethod(final?.input_method) || _inputMethod),
                    is_sample: _isSample, surface: "tool", authenticated: !!user,
                });
            } catch (_) { /* analytics best-effort */ }
        } catch (err) {
            const detail = err?.response?.data?.detail;
            if (detail && typeof detail === "object" && (detail.error === "cooldown_active" || detail.error === "monthly_limit" || detail.error === "daily_limit")) {
                setLimitInfo(detail);
                setError(detail.message);
                setUsage((u) => u ? { ...u, allowed: false, used_count: (detail.used_count ?? (u.used_count + 1)), remaining: 0, days_until_next_use: detail.days_until_next_use ?? u.days_until_next_use } : u);
            } else {
                setError(typeof detail === "string" ? detail : detail?.message || err?.message || "Could not decode the statement.");
            }
            // Accepted decoding request that failed to produce usable results.
            // (Validation / limit / guard rejections never set _started, so
            // they are not counted as decode failures.)
            if (_started) {
                try { ga4Track.decoderFailed(_runId, { input_method: _inputMethod, is_sample: _isSample, surface: "tool", authenticated: !!user }); } catch (_) { /* analytics best-effort */ }
            }
        } finally {
            setLoading(false);
        }
    };

    // "Try it with an example statement": fill the box with a clearly-fictional
    // sample, flag it as an example, and immediately run a real decode.
    const loadExample = () => {
        setMode("text");
        setText(SAMPLE_STATEMENT);
        setIsExample(true);
        setResult(null);
        setError(null);
        setGuard(null);
        setLimitInfo(null);
        submit(SAMPLE_STATEMENT);
    };

    return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolStatementDecoder} jsonLd={_toolJsonLd(SEO.toolStatementDecoder)} />
            <MarketingHeader />

            <ToolHero toolKey="statement-decoder" wide />
            <section className="mx-auto max-w-[1720px] px-6 pt-1 pb-2">
                <AboutBackLink />
            </section>

            <section className="mx-auto max-w-[1720px] px-6 pb-20" data-testid="statement-decoder-tool">
                <ProfileInlinePrompts where="statement_decoder" />
                {usage && !user && (
                    <div className={`mb-6 rounded-2xl border p-5 flex items-center justify-between gap-4 flex-wrap ${usage.remaining > 0 ? "bg-gradient-to-r from-sage/15 to-sage/5 border-sage/40" : "bg-gradient-to-r from-gold/15 to-gold/5 border-gold/45"}`} data-testid="usage-counter-banner">
                        <div className="flex items-start gap-3">
                            <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${usage.remaining > 0 ? "bg-sage" : "bg-[#A5512B]"}`}>
                                {usage.remaining > 0 ? <Sparkles className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                            </span>
                            <div>
                                <div className="text-sm text-primary-k">
                                    <strong>{usage.remaining} of 1</strong> free statement{usage.remaining === 1 ? "" : "s"} remaining in your 120-day window
                                </div>
                                <div className="text-xs text-muted-k mt-0.5">
                                    {usage.remaining > 0
                                        ? "Start a free trial to unlock unlimited statements and every Wayly tool."
                                        : (usage.reset_at && usage.days_until_next_use > 0
                                            ? `Your next free statement opens in ${usage.days_until_next_use} day${usage.days_until_next_use === 1 ? "" : "s"}, or start a plan to keep going now.`
                                            : "Start a plan to keep going right away.")}
                                </div>
                            </div>
                        </div>
                        {usage.remaining === 0 && (
                            <div className="flex items-center gap-3 flex-wrap">
                                <Link to="/login" className="text-xs font-semibold text-primary-k underline underline-offset-2">Sign in</Link>
                                <Link to="/signup?plan=solo" className="inline-flex items-center gap-1.5 text-sm font-semibold bg-[#A5512B] text-white rounded-lg px-4 py-2 shadow-sm" data-testid="usage-upgrade-btn">
                                    Start free trial · Solo $24.50/fortnight <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                        )}
                    </div>
                )}
                {/* Entry point for LOGGED-OUT visitors who don't have a statement to hand. */}
                {!user && (
                <div className="mb-6 rounded-2xl border border-kindred bg-surface p-5 sm:p-6" data-testid="sd-start-here">
                    <div className="flex items-center gap-2">
                        <HelpCircle className="h-5 w-5 text-primary-k" />
                        <h2 className="font-heading text-lg text-primary-k">Not sure where to start?</h2>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <Link
                            to="/articles/support-at-home-statement"
                            data-testid="sd-start-statement-guide"
                            className="group flex flex-col rounded-xl border border-kindred bg-surface-2 p-4 hover:border-primary-k/40 transition-colors"
                        >
                            <FileText className="h-5 w-5 text-primary-k" />
                            <span className="mt-2 text-sm font-semibold text-primary-k">Don't have your statement yet?</span>
                            <span className="mt-1 text-xs text-muted-k">See what a Support at Home statement looks like</span>
                            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary-k">Read the guide <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
                        </Link>
                        <Link
                            to="/articles/support-at-home-explained"
                            data-testid="sd-start-sah-explainer"
                            className="group flex flex-col rounded-xl border border-kindred bg-surface-2 p-4 hover:border-primary-k/40 transition-colors"
                        >
                            <BookOpen className="h-5 w-5 text-primary-k" />
                            <span className="mt-2 text-sm font-semibold text-primary-k">New to Support at Home?</span>
                            <span className="mt-1 text-xs text-muted-k">Start with a plain-English explainer</span>
                            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary-k">Start here <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
                        </Link>
                        <button
                            type="button"
                            onClick={loadExample}
                            disabled={loading}
                            data-testid="sd-try-example"
                            className="group flex flex-col rounded-xl border border-gold/40 bg-gold/10 p-4 text-left hover:bg-gold/15 transition-colors disabled:opacity-60"
                        >
                            <PlayCircle className="h-5 w-5 text-[#A5512B]" />
                            <span className="mt-2 text-sm font-semibold text-primary-k">Don't have one to hand?</span>
                            <span className="mt-1 text-xs text-muted-k">Try it with an example statement</span>
                            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#A5512B]">Run the example <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
                        </button>
                    </div>
                </div>
                )}

                <div id="decode" className="bg-surface border border-kindred rounded-2xl p-6">
                    <div className="flex gap-2 flex-wrap" role="tablist">
                        {[
                            { v: "text", label: "Paste text" },
                            { v: "file", label: "Upload file or photo" },
                        ].map((m) => (
                            <button
                                key={m.v}
                                onClick={() => { setMode(m.v); setResult(null); }}
                                data-testid={`mode-${m.v}`}
                                className={`px-4 py-2 rounded-full text-sm transition-colors ${
                                    mode === m.v ? "bg-primary-k text-white" : "bg-surface-2 text-muted-k hover:text-primary-k"
                                }`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>

                    {mode === "text" && (
                        <>
                            {isExample && (
                                <div className="mt-4 flex items-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-primary-k" data-testid="sd-example-notice">
                                    <AlertTriangle className="h-4 w-4 flex-none text-[#A5512B]" />
                                    This is an example statement, not a real person's data.
                                </div>
                            )}
                            <textarea
                                value={text}
                                onChange={(e) => { setText(e.target.value); if (isExample) setIsExample(false); }}
                                rows={12}
                                placeholder="Paste your statement text here..."
                                data-testid="decoder-textarea"
                                className="mt-4 w-full font-mono text-xs leading-relaxed rounded-md border border-kindred bg-surface-2 p-3 focus:outline-none focus:ring-2 ring-primary-k"
                            />
                            <AcceptedFormatsPanel />
                        </>
                    )}

                    {mode === "file" && (
                        <>
                            {!file ? (
                                <div
                                    className={`mt-4 rounded-xl border-2 border-dashed bg-surface-2 p-10 text-center cursor-pointer transition-colors ${active ? "border-gold bg-surface scale-[1.01]" : "border-kindred hover:bg-surface"}`}
                                    onDragOver={(e) => { e.preventDefault(); setActive(true); }}
                                    onDragLeave={() => setActive(false)}
                                    onDrop={(e) => { e.preventDefault(); setActive(false); setFile(e.dataTransfer.files?.[0] || null); }}
                                    onClick={() => fileRef.current?.click()}
                                    data-testid="decoder-dropzone"
                                >
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept=".pdf.doc.docx.txt.jpg.jpeg.png.heic.heif.webp"
                                        className="hidden"
                                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                                    />
                                    <Upload className={`h-12 w-12 mx-auto text-primary-k transition-transform ${active ? "scale-110" : ""}`} />
                                    <div className="font-heading text-xl text-primary-k mt-3">Upload your statement here</div>
                                    <div className="text-sm text-muted-k mt-1">or click to browse files</div>
                                    <div className="text-xs text-muted-k mt-3">PDF · Word · TXT · JPG · PNG · HEIC · WEBP</div>
                                </div>
                            ) : (
                                <div className="mt-4">
                                    <FilePreviewPanel file={file} onClear={() => { setFile(null); fileRef.current && (fileRef.current.value = ""); }} />
                                </div>
                            )}
                            <AcceptedFormatsPanel />
                            <PhotoTipsAccordion />
                        </>
                    )}

                    <button
                        onClick={submit}
                        disabled={loading || !!limitInfo || (mode === "file" && !file) || (mode === "text" && !text.trim())}
                        data-testid="decoder-submit"
                        className="mt-4 w-full bg-primary-k text-white rounded-full py-3 hover:bg-[#091D33] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                        {loading ? "Reading your statement…" : "Explain my statement"}
                    </button>

                    {loading && <DecoderProgress active={loading} />}

                    {limitInfo && !isPaidUser && (
                        <div className="mt-4 rounded-xl border border-gold/40 bg-gold/10 p-5" data-testid="sd-daily-limit">
                            <div className="flex items-start gap-3">
                                <Clock className="h-5 w-5 text-primary-k mt-0.5 flex-shrink-0" />
                                <div className="flex-1">
                                    <div className="font-medium text-primary-k">You have used your free statement.</div>
                                    <p className="text-sm text-muted-k mt-1">
                                        {limitInfo?.days_until_next_use > 0
                                            ? `The next free one is available in ${limitInfo.days_until_next_use} day${limitInfo.days_until_next_use === 1 ? "" : "s"}. Or start a 7-day free trial to run unlimited statements.`
                                            : "Start a 7-day free trial to run unlimited statements."}
                                    </p>
                                    {countdown && (
                                        <p className="text-xs text-muted-k mt-2 tabular-nums">Resets in: <span className="font-semibold text-primary-k">{countdown}</span></p>
                                    )}
                                    <div className="mt-4 flex flex-wrap gap-2">
                                        <Link to="/signup?plan=solo" data-testid="sd-limit-trial" className="text-sm bg-gold text-white font-semibold rounded-md px-4 py-2">Start free trial →</Link>
                                        <Link to="/login" data-testid="sd-limit-signin" className="text-sm border border-kindred rounded-md px-4 py-2 text-primary-k hover:bg-surface-2">Sign in →</Link>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {error && !limitInfo && (
                        <div className="mt-4 flex items-start gap-2 text-sm text-terracotta bg-[#fbf2eb] border border-[#e8c6b0] rounded-md p-3">
                            <AlertTriangle className="h-4 w-4 mt-0.5" /><span>{error}</span>
                        </div>
                    )}

                    {guard && (
                        <div className="mt-6" data-testid="decoder-upload-guard">
                            <UploadGuardNotice strict verdict={guard} onChooseAnother={() => { setGuard(null); setFile(null); setText(""); }} />
                        </div>
                    )}

                    {result && (
                        <div ref={resultRef} className="mt-6 animate-fade-up scroll-mt-20" data-testid="decoder-result">
                            {savedToAccount && (
                                <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-sage/40 bg-sage/10 px-4 py-3" data-testid="decoder-saved-banner">
                                    <span className="text-sm text-primary-k">Saved to your account, reopen it any time.</span>
                                    <Link to="/app/saved-checks" data-testid="decoder-saved-link" className="text-sm font-semibold text-primary-k underline whitespace-nowrap">Your saved checks</Link>
                                </div>
                            )}
                            {result.identity_warning && (
                                <div className="mb-5 flex items-start gap-3 rounded-2xl border-2 border-terracotta bg-terracotta/10 px-4 py-3.5" data-testid="decoder-identity-warning" role="alert">
                                    <AlertTriangle className="mt-0.5 h-5 w-5 text-terracotta flex-shrink-0" aria-hidden="true" />
                                    <div className="flex-1 text-sm text-primary-k">
                                        <p className="font-semibold text-terracotta">{result.identity_warning.title}</p>
                                        <p className="mt-1 leading-relaxed">{result.identity_warning.message}</p>
                                    </div>
                                </div>
                            )}
                            {result.duplicate_warning && (
                                <div className="mb-5 flex items-start gap-3 rounded-2xl border border-wayly-gold-300 bg-wayly-gold-50 px-4 py-3" data-testid="decoder-duplicate-warning" role="status">
                                    <span className="mt-0.5 text-wayly-gold-700">⚠️</span>
                                    <div className="flex-1 text-sm text-[#5A4A1C]">
                                        <p className="font-semibold">{result.duplicate_warning.message}</p>
                                        {result.duplicate_warning.existing_statement_id && (
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/app/statements/${result.duplicate_warning.existing_statement_id}`)}
                                                data-testid="decoder-duplicate-view"
                                                className="mt-1 inline-block font-semibold underline"
                                            >
                                                Open the statement you already have
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                            {result.publishable !== false && (() => {
                                const ss = result.audit?.statement_summary || {};
                                const svcCtx = buildServiceContext(
                                    result.line_items || result.extracted?.line_items || [],
                                    result.anomalies || result.audit?.anomalies || [],
                                );
                                return (
                                    <SmartAISummary
                                        pageKey="statement-decoder-run"
                                        context={{
                                            provider: ss.provider_name || ss.provider || result.extracted?.provider_name || null,
                                            period: ss.period_label || result.extracted?.period_label || null,
                                            gross_aud: ss.total_gross ?? null,
                                            you_paid_aud: ss.total_participant_contribution ?? null,
                                            government_paid_aud: ss.total_government_paid ?? null,
                                            anomaly_count: (result.anomalies || result.audit?.anomalies || []).length,
                                            ...svcCtx,
                                        }}
                                    />
                                );
                            })()}
                            {/* DEC-1 publish gate: charts consume the untrusted
                                totals, so hide them when the statement is blocked. */}
                            {result.publishable !== false && (
                                <>
                                    <div className="mt-4" />
                                    <StatementInsightGraphics stmt={{ audit_json: result.audit, anomalies: result.anomalies || result.audit?.anomalies }} />
                                </>
                            )}
                            <div className="mt-5" />
                            <DecoderResultView result={result} onDraftLetter={draftLetterFromAnomaly} onDraftAll={draftAllBlockers} />
                            {!isPaidUser && (
                                <div className="mt-5 rounded-xl border border-kindred bg-surface-2 p-5 text-center" data-testid="decoder-result-trial-block">
                                    <Link
                                        to="/signup?plan=solo"
                                        data-testid="decoder-result-trial-cta"
                                        className="inline-flex items-center gap-2 bg-gold text-white font-semibold rounded-full px-6 py-3 hover:opacity-90"
                                    >
                                        Start your 7-day free trial <ArrowRight className="h-4 w-4" />
                                    </Link>
                                    <p className="mt-2 text-xs text-muted-k">
                                        Free for 7 days, then A$24.50 per fortnight (Solo) unless cancelled. Cancel any time.
                                    </p>
                                </div>
                            )}
                            {result.persisted_statement_id && (() => {
                                const ss = result.audit?.statement_summary || {};
                                return (
                                    <>
                                        <div className="mt-5" />
                                        <StatementAskWayly
                                            statementId={result.persisted_statement_id}
                                            providerName={ss.provider_name || ss.provider || null}
                                            periodLabel={ss.period_label || null}
                                        />
                                        <div className="mt-5" />
                                        <StatementRightsPanel statementId={result.persisted_statement_id} />
                                    </>
                                );
                            })()}

                            <ReportIssueButton variant="inline" toolName="Statement Decoder" toolLabel="Statement Explainer" toolOutput={result} />

                            {/* UXF-1 v3 spec 3.23, automated decision disclosure. */}
                            {isEnabled("uxf_v3.disclosure") && (
                                <div className="mt-6">
                                    <AutomatedDecisionDisclosure
                                        body="This decode and its anomaly list were produced automatically by comparing every line of your statement to Support at Home rules. Confidence varies per finding, shown on each anomaly card. You can ask any Wayly team member to review anything that looks wrong."
                                        contactUrl="/contact"
                                        testId="decoder-automated-decision"
                                    />
                                </div>
                            )}

                            {!isPaidUser && (
                                <div className="bg-surface-2 rounded-xl p-5 border border-kindred mt-6">
                                    <div className="font-medium text-primary-k">Want this every month, automatically?</div>
                                    <p className="text-sm text-muted-k mt-1">Wayly watches every statement, alerts you when something's off, and tracks your quarterly budget across all three streams.</p>
                                    <div className="mt-3 flex items-center gap-3 flex-wrap">
                                        <Link to="/signup" className="text-sm bg-primary-k text-white rounded-lg px-5 py-2.5 hover:bg-[#091D33]" data-testid="decoder-upgrade">
                                            Start 7-day free trial
                                        </Link>
                                        <Link to="/ai-tools/budget-calculator" className="text-sm text-primary-k underline inline-flex items-center gap-1">
                                            Calculate your budget <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    </div>
                                    <div className="mt-4 pt-4 border-t border-kindred">
                                        <EmailResultButton
                                            tool="Statement Explainer"
                                            headline={result.summary?.slice(0, 200) || "Your statement, explained"}
                                            bodyHtml={`<h3 style="font-family:Georgia,serif;color:#0E2A47">Plain-English summary</h3><p>${(result.summary || "").replace(/</g, "&lt;")}</p><h3 style="font-family:Georgia,serif;color:#0E2A47;margin-top:24px">Line items</h3><ul>${(result.line_items || []).map(li => `<li>${li.date}, ${li.service_name} (${li.stream}), $${(li.total || 0).toFixed(2)}</li>`).join("")}</ul>${(result.anomalies || []).length ? `<h3 style="font-family:Georgia,serif;color:#E07A5F;margin-top:24px">Things to check</h3><ul>${(result.anomalies || []).map(a => `<li><strong>${a.headline || a.title}</strong>, ${a.detail || ""}${a.suggested_action ? ` → <em>${a.suggested_action}</em>` : ""}</li>`).join("")}</ul>` : ""}`}
                                        />
                                    </div>
                                </div>
                            )}

                            {isPaidUser && (
                                <div className="bg-surface-2 rounded-xl p-5 border border-kindred mt-6">
                                    <div className="font-medium text-primary-k">Save this statement to your account</div>
                                    <p className="text-sm text-muted-k mt-1">Wayly will keep it with your other statements so you can compare month-to-month.</p>
                                    <div className="mt-4">
                                        <EmailResultButton
                                            tool="Statement Explainer"
                                            headline={result.summary?.slice(0, 200) || "Your statement, explained"}
                                            bodyHtml={`<h3 style="font-family:Georgia,serif;color:#0E2A47">Plain-English summary</h3><p>${(result.summary || "").replace(/</g, "&lt;")}</p><h3 style="font-family:Georgia,serif;color:#0E2A47;margin-top:24px">Line items</h3><ul>${(result.line_items || []).map(li => `<li>${li.date}, ${li.service_name} (${li.stream}), $${(li.total || 0).toFixed(2)}</li>`).join("")}</ul>${(result.anomalies || []).length ? `<h3 style="font-family:Georgia,serif;color:#E07A5F;margin-top:24px">Things to check</h3><ul>${(result.anomalies || []).map(a => `<li><strong>${a.headline || a.title}</strong>, ${a.detail || ""}${a.suggested_action ? ` → <em>${a.suggested_action}</em>` : ""}</li>`).join("")}</ul>` : ""}`}
                                        />
                                    </div>
                                </div>
                            )}

                            {!isPaidUser && (
                                <div className="bg-primary-k text-white rounded-2xl p-7 mt-6" data-testid="sd-conversion-panel">
                                    <p className="text-[11px] uppercase tracking-[0.18em] text-gold">1 free statement every 120 days</p>
                                    <h3 className="font-heading text-2xl mt-2 leading-snug">Want to keep an eye on every statement?</h3>
                                    <p className="mt-3 text-white/85 leading-relaxed">Solo and Family plans include unlimited statements, so you can run every statement through Wayly and see anything worth raising.</p>
                                    <ul className="mt-5 space-y-2 text-sm text-white/90">
                                        <li className="flex items-start gap-2"><span className="text-gold">✦</span> All {TOOL_COUNT} AI tools, unlimited</li>
                                        <li className="flex items-start gap-2"><span className="text-gold">✦</span> Checks for possible issues on every statement</li>
                                        <li className="flex items-start gap-2"><span className="text-gold">✦</span> Budget tracking plus lifetime cap monitor</li>
                                        <li className="flex items-start gap-2"><span className="text-gold">✦</span> Family sharing (Family plan)</li>
                                    </ul>
                                    <Link to="/signup?plan=solo" data-testid="sd-conversion-cta" className="mt-6 w-full bg-gold text-white font-semibold rounded-md py-3 inline-flex items-center justify-center gap-2">
                                        Start free 7-day trial <ArrowRight className="h-4 w-4" />
                                    </Link>
                                    <p className="text-center text-xs text-white/70 mt-3">Cancel any time from your account.</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {!result && <DecoderSampleResult />}

                {/* How-to walkthrough video, plays for everyone (authed or not), web + mobile. */}
                <section className="mt-16" data-testid="sd-how-to-video" aria-label="How to use the Statement Explainer">
                    <div className="text-center max-w-2xl mx-auto">
                        <span className="overline">Watch the walkthrough</span>
                        <h2 className="font-heading text-3xl text-primary-k tracking-tight mt-3">How to use the Support at Home Statement Explainer</h2>
                        <p className="mt-3 text-muted-k leading-relaxed">A quick walkthrough: paste or upload a Support at Home statement, then read the plain-English summary, line items, and possible issues Wayly points out for you.</p>
                    </div>
                    <div className="mt-10 max-w-4xl mx-auto">
                        <div className="rounded-2xl overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.18)] border border-kindred bg-black">
                            <video
                                src={HOW_TO_VIDEO_URL}
                                controls
                                playsInline
                                preload="metadata"
                                poster="/marketing/ai-tool-statement-decoder.png"
                                className="w-full aspect-[3840/2084] bg-black"
                                data-testid="sd-how-to-video-player"
                            >
                                Sorry, your browser does not support embedded videos.
                            </video>
                        </div>
                    </div>
                </section>

                <div className="mt-6 grid sm:grid-cols-2 gap-4">
                    <Link to="/ai-tools/budget-calculator" className="bg-sage/10 border border-sage/30 rounded-xl p-4 hover:bg-sage/20 transition-colors" data-testid="related-tool-budget-calculator">
                        <div className="overline">Related tool</div>
                        <div className="font-heading text-lg text-primary-k mt-1">Support at Home Budget Calculator →</div>
                    </Link>
                    <Link to="/ai-tools/provider-price-checker" className="bg-gold/10 border border-gold/30 rounded-xl p-4 hover:bg-gold/20 transition-colors" data-testid="related-tool-provider-price-checker">
                        <div className="overline">Related tool</div>
                        <div className="font-heading text-lg text-primary-k mt-1">Aged Care Provider Price Checker →</div>
                    </Link>
                </div>
            </section>
            <section className="max-w-5xl mx-auto px-4 sm:px-8">
                <ToolExplainer toolKey="statement-decoder" />
            </section>
            <section className="max-w-5xl mx-auto px-4 sm:px-8 mt-6">
                <ContextualHelp toolKey="statement-decoder" />
            </section>
            <ToolRelatedLinks slug="statement-decoder" />
            <Footer />
        </div>
    );
}
