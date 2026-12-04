import React, { useEffect, useMemo, useRef, useState } from "react";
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
import ClassificationSampleResult from "@/components/tool-samples/ClassificationSampleResult";
import { ScreenshotStatement } from "@/components/Screenshots";
import useToolAccess from "@/hooks/useToolAccess";
import { useAuth } from "@/context/AuthContext";
import FreeAllowanceBadge from "@/components/FreeAllowanceBadge";
import useScrollToResult from "@/hooks/useScrollToResult";
import { trackToolComplete } from "@/lib/metaPixel";
import { api, formatAUD } from "@/lib/api";
import { usePersona } from "@/lib/persona";
import { useParticipants } from "@/context/ParticipantsContext";
import { useTheme } from "@/uxf";
import { CSC_QUESTIONS } from "@/data/cscQuestions";
import { Loader2, Sparkles, ArrowRight, ArrowLeft, Check, ChevronDown, ChevronUp, RefreshCcw, CheckCircle2, Download, Mail, Info, Clock, Save, BookmarkPlus, FolderOpen, Trash2, Droplet, Home, HeartPulse } from "lucide-react";

import SeoHead, { softwareApplicationLd, howToLd, faqLd, breadcrumbLd } from "@/seo/SeoHead";
import { SEO } from "@/seo/pageConfig";

const DRAFT_KEY = "csc.run.draft";
const LATEST_KEY = "csc.run.latest.v1";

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

// ============================================================================
// Small building blocks
// ============================================================================

function ProgressBar({ answered, total }) {
    const pct = Math.round((answered / total) * 100);
    return (
        <div className="mb-6" data-testid="csc-progress">
            <div className="flex justify-between text-xs text-muted-k mb-1.5">
                <span>{answered} of {total} answered</span>
                <span>{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                <div className="h-full bg-primary-k transition-colors" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

const CONFIDENCE_HELP = {
    high: "High confidence: your answers point clearly to this band, so this estimate is a strong guide.",
    medium: "Medium confidence: a few answers could shift the band up or down, so treat this as a solid guide rather than a fixed answer.",
    low: "Low confidence: your answers were mixed, so this is a rough starting point. The real band could differ.",
};

function ConfidencePill({ confidence }) {
    const cfg = {
        high: { label: "High confidence", bg: "bg-[#6d907d]", fg: "text-white" },
        medium: { label: "Medium confidence", bg: "bg-[#f5efe3] border border-[#6d907d]", fg: "text-primary-k" },
        low: { label: "Low confidence", bg: "bg-[#c86540]", fg: "text-white" },
    }[confidence] || { label: confidence, bg: "bg-surface-2", fg: "text-primary-k" };
    const help = CONFIDENCE_HELP[confidence] || "How sure we are about this estimate, based on your answers.";
    return (
        <span
            className={`group relative inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium cursor-help ${cfg.bg} ${cfg.fg}`}
            data-testid={`csc-confidence-${confidence}`}
            title={help}
        >
            {cfg.label}
            <Info className="h-3 w-3 opacity-70" aria-hidden="true" />
            <span
                role="tooltip"
                className="pointer-events-none absolute left-0 top-full z-30 mt-2 hidden w-60 rounded-lg bg-primary-k p-2.5 text-[11px] font-normal normal-case leading-snug tracking-normal text-white shadow-lg group-hover:block"
                data-testid={`csc-confidence-help-${confidence}`}
            >
                {help}
            </span>
        </span>
    );
}

function QuestionCard({ index, question, persona, value, onChange }) {
    const [hoverValue, setHoverValue] = useState(null);
    const stem = question.stem[persona] || question.stem.caregiver;
    // Show the anchor for whatever is hovered, otherwise the selected option.
    // Rendered in a fixed-height slot BELOW the grid so revealing it never
    // resizes the option buttons (which used to cause the whole list to shake).
    const activeAnchorKey = hoverValue || value;
    const activeAnchor = activeAnchorKey ? question.anchors?.[activeAnchorKey] : null;
    return (
        <div className="border-b border-kindred pb-5" data-testid={`csc-q-${question.id}`}>
            <div className="text-sm text-primary-k font-medium">
                <span className="text-muted-k">{index + 1}.</span> {stem}
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {question.scale.map((opt) => {
                    const selected = value === opt.value;
                    const isNotSure = opt.value === "not_sure";
                    return (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => onChange(opt.value)}
                            onMouseEnter={() => setHoverValue(opt.value)}
                            onMouseLeave={() => setHoverValue(null)}
                            onFocus={() => setHoverValue(opt.value)}
                            onBlur={() => setHoverValue(null)}
                            data-testid={`csc-q-${question.id}-${opt.value}`}
                            className={`text-left text-sm rounded-lg border-2 px-3 py-2.5 transition-colors duration-150 ${
                                selected
                                    ? "border-primary-k bg-primary-k text-white font-semibold shadow-sm"
                                    : isNotSure
                                        ? "border-dashed border-[rgba(14,77,82,0.30)] bg-[rgba(14,77,82,0.03)] text-muted-k hover:bg-[rgba(14,77,82,0.08)]"
                                        : "border-[rgba(14,77,82,0.30)] bg-[rgba(14,77,82,0.05)] text-primary-k hover:bg-[rgba(14,77,82,0.13)] hover:border-primary-k"
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>
            {/* Fixed-height hint slot, content changes but height does not */}
            <div className="mt-2 min-h-[1.5rem] text-xs text-muted-k leading-snug" aria-live="polite" data-testid={`csc-q-${question.id}-anchor`}>
                {activeAnchor || ""}
            </div>
        </div>
    );
}

// ============================================================================
// Results screen (§6)
// ============================================================================

function ProfileHeader({ result, current, bands }) {
    const c = result.classification;
    const rangeLabel = c.range_low === c.range_high
        ? `Classification ${c.primary}`
        : `Classification ${c.range_low} to ${c.range_high}`;
    // Plain-language, jargon-free summary sourced from the primary band's
    // everyday descriptor (replaces the clinical "Jean-style profile" text).
    const primaryBand = (bands || []).find((b) => b.classification === c.primary);
    const plain = primaryBand?.plain
        || "This is the level of Support at Home funding your answers point to.";
    const weekLow = formatAUD(Math.round((c.annual_budget_low || 0) / 52));
    const weekHigh = formatAUD(Math.round((c.annual_budget_high || 0) / 52));
    const levels = [1, 2, 3, 4, 5, 6, 7, 8];
    const [selectedLevel, setSelectedLevel] = useState(null);
    // Drag-highlight: dragging a finger/pointer across the bars previews each
    // level's funding as you move (in addition to tapping a single level).
    const scaleRef = useRef(null);
    const draggingRef = useRef(false);
    const pickFromClientX = (clientX) => {
        const el = scaleRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const idx = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
        setSelectedLevel(idx + 1);
    };
    return (
        <div className="rounded-3xl section-teal p-7 sm:p-9 shadow-sm" data-testid="csc-result-header">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <ConfidencePill confidence={c.confidence} />
                {result.gap_detected && result.gap_direction === "up" && (
                    <span className="text-xs font-semibold bg-white/15 text-white rounded-full px-3 py-1" data-testid="csc-gap-badge">
                        Higher than your current Classification {current}
                    </span>
                )}
            </div>
            <div className="text-xs uppercase tracking-[0.18em] text-white/60">Your indicative band</div>
            <div className="mt-2 font-heading text-4xl sm:text-6xl text-white tracking-tight leading-none">{rangeLabel}</div>
            {primaryBand?.headline && (
                <div className="mt-3 text-lg text-white font-medium">{primaryBand.headline}</div>
            )}
            <p className="mt-3 text-base text-white/85 leading-relaxed max-w-2xl">{plain}</p>

            {/* Visual band scale (1 to 8), where the answers land at a glance */}
            <div className="mt-7" data-testid="csc-band-scale">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-white/55 mb-2">
                    <span>Lower needs</span>
                    <span>Higher needs</span>
                </div>
                <div
                    ref={scaleRef}
                    className="flex items-end gap-1.5 sm:gap-2 touch-none select-none"
                    onPointerDown={(e) => { draggingRef.current = true; pickFromClientX(e.clientX); }}
                    onPointerMove={(e) => { if (draggingRef.current) pickFromClientX(e.clientX); }}
                    onPointerUp={() => { draggingRef.current = false; }}
                    onPointerLeave={() => { draggingRef.current = false; }}
                >
                    {levels.map((n) => {
                        const inRange = n >= c.range_low && n <= c.range_high;
                        const isPrimary = n === c.primary;
                        const isSelected = n === selectedLevel;
                        return (
                            <button
                                key={n}
                                type="button"
                                onClick={() => setSelectedLevel(n)}
                                className={`flex-1 flex flex-col items-center gap-1.5 rounded-lg pt-1 pb-0.5 transition-colors ${isSelected ? "bg-white/10 ring-1 ring-white/40" : "hover:bg-white/5"}`}
                                data-testid={`csc-scale-${n}`}
                                aria-pressed={isSelected}
                            >
                                <div
                                    className={`w-full rounded-full transition-colors ${
                                        isPrimary ? "bg-gold h-9 shadow-[0_0_0_2px_rgba(255,255,255,0.35)]"
                                            : inRange ? "bg-[#8FBF95] h-6"
                                                : "bg-white/15 h-3.5"
                                    }`}
                                />
                                <span className={`text-[11px] tabular-nums ${isPrimary ? "text-gold font-bold" : inRange ? "text-white font-semibold" : "text-white/40"}`}>{n}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="mt-2 text-[10px] text-white/45" data-testid="csc-scale-hint">Drag or tap any level to see its funding</div>
                {selectedLevel && (() => {
                    const sb = (bands || []).find((b) => b.classification === selectedLevel);
                    if (!sb) return null;
                    const wk = formatAUD(Math.round((sb.annual_budget || 0) / 52));
                    const qt = formatAUD(Math.round((sb.annual_budget || 0) / 4));
                    return (
                        <div className="mt-3 rounded-2xl bg-white/12 border border-white/15 p-4 wayly-fade-up" data-testid="csc-scale-detail">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="text-sm font-bold text-white">Classification {selectedLevel}{selectedLevel === c.primary ? " · your likely band" : ""}</div>
                                <button type="button" onClick={() => setSelectedLevel(null)} className="text-xs text-white/60 hover:text-white" data-testid="csc-scale-detail-close">Close</button>
                            </div>
                            {sb.headline && <div className="text-xs text-white/70 mt-0.5">{sb.headline}</div>}
                            <div className="mt-3 grid grid-cols-3 gap-2">
                                <div><div className="text-[10px] uppercase tracking-wider text-white/55">Per year</div><div className="font-heading text-lg text-white tabular-nums">{formatAUD(sb.annual_budget)}</div></div>
                                <div><div className="text-[10px] uppercase tracking-wider text-white/55">Per quarter</div><div className="font-heading text-lg text-white tabular-nums">{qt}</div></div>
                                <div><div className="text-[10px] uppercase tracking-wider text-white/55">Per week</div><div className="font-heading text-lg text-white tabular-nums">{wk}</div></div>
                            </div>
                        </div>
                    );
                })()}
            </div>

            {/* Budget, big and clear, colour-accented so each timeframe reads apart */}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-white/12 p-4 border-l-4 border-gold">
                    <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-white/70">
                        <span className="h-2 w-2 rounded-full bg-gold" /> Per year
                    </div>
                    <div className="mt-1.5 font-heading text-2xl text-white tabular-nums">
                        {formatAUD(c.annual_budget_low)} <span className="text-white/50 text-base">to</span> {formatAUD(c.annual_budget_high)}
                    </div>
                </div>
                <div className="rounded-2xl bg-white/12 p-4 border-l-4 border-[#8FBF95]">
                    <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-white/70">
                        <span className="h-2 w-2 rounded-full bg-[#8FBF95]" /> Per quarter
                    </div>
                    <div className="mt-1.5 font-heading text-2xl text-white tabular-nums">
                        {formatAUD(c.quarterly_budget_low)} <span className="text-white/50 text-base">to</span> {formatAUD(c.quarterly_budget_high)}
                    </div>
                </div>
                <div className="rounded-2xl bg-white/12 p-4 border-l-4 border-[#A3CBCC]">
                    <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-white/70">
                        <span className="h-2 w-2 rounded-full bg-[#A3CBCC]" /> Per week
                    </div>
                    <div className="mt-1.5 font-heading text-2xl text-white tabular-nums">
                        {weekLow} <span className="text-white/50 text-base">to</span> {weekHigh}
                    </div>
                </div>
            </div>
            <p className="mt-4 text-xs text-white/70 leading-relaxed max-w-2xl">
                Higher classifications fund more care. The government pays most of this amount; your share depends on your income. These are indicative figures based on your answers.
            </p>
        </div>
    );
}

// Plain-English "Wayly Summary", translates the band + budget into everyday
// terms (weekly figure, who pays) so the numbers actually mean something.
function WaylySummary({ result, bands, persona }) {
    const c = result.classification;
    const primaryBand = (bands || []).find((b) => b.classification === c.primary);
    const subject = persona === "participant" ? "you" : "they";
    const subjectCap = persona === "participant" ? "You" : "They";
    const weekLow = formatAUD(Math.round((c.annual_budget_low || 0) / 52));
    const weekHigh = formatAUD(Math.round((c.annual_budget_high || 0) / 52));
    const headline = primaryBand?.headline ? primaryBand.headline.toLowerCase() : "this level of support";
    const gapUp = result.gap_detected && result.gap_direction === "up";
    return (
        <div className="rounded-3xl bg-surface border-2 border-gold/40 p-6 sm:p-7 shadow-sm" data-testid="csc-wayly-summary">
            <div className="flex items-center gap-2 mb-3">
                <span className="h-8 w-8 rounded-full bg-gold/20 flex items-center justify-center">
                    <Sparkles className="h-4 w-4 text-clay-k" />
                </span>
                <span className="text-xs uppercase tracking-[0.18em] text-clay-k font-semibold">Wayly Summary</span>
            </div>
            <p className="text-lg text-primary-k leading-relaxed">
                Based on the answers, {subject} look{persona === "participant" ? "" : ""} like someone who needs <strong>{headline}</strong>. {primaryBand?.plain}
            </p>
            <p className="mt-3 text-base text-muted-k leading-relaxed">
                That points to <strong className="text-primary-k">{c.range_low === c.range_high ? `Classification ${c.primary}` : `Classification ${c.range_low} to ${c.range_high}`}</strong>. At this level, Support at Home would fund roughly <strong className="text-primary-k">{weekLow} to {weekHigh} a week</strong> of care. The government pays most of this; {subject} pay a small share based on income.
            </p>
            {gapUp && (
                <div className="mt-4 rounded-xl section-clay-soft border border-clay/30 p-4 text-sm text-primary-k">
                    {subjectCap} answered as if {subject} need more help than the current classification usually covers. That is common, and it is a normal reason to ask My Aged Care for a reassessment.
                </div>
            )}
        </div>
    );
}

// Horizontal comparison of all 8 classifications, highlighting the band the
// user's answers point to. Gives an at-a-glance sense of where they sit.
function ClassificationComparison({ result, bands }) {
    const { isDark } = useTheme();
    if (!bands?.length) return null;
    const c = result.classification;
    const maxAnnual = Math.max(...bands.map((b) => b.annual_budget || 0)) || 1;
    const weekly = (v) => formatAUD(Math.round((v || 0) / 52));
    return (
        <div className="rounded-3xl section-sage-soft border border-kindred p-6 sm:p-7" data-testid="csc-comparison">
            <div className="text-xs uppercase tracking-[0.18em] text-sage font-semibold">How the levels compare</div>
            <h3 className="mt-1 font-heading text-2xl text-primary-k">The 8 Support at Home levels</h3>
            <p className="mt-1 text-sm text-muted-k">Each level funds a set amount of care per year. Higher levels mean more help. Your likely band is highlighted.</p>
            <div className="mt-5 space-y-2.5">
                {bands.map((b) => {
                    const inRange = b.classification >= c.range_low && b.classification <= c.range_high;
                    const isPrimary = b.classification === c.primary;
                    const w = Math.max(6, Math.round((b.annual_budget / maxAnnual) * 100));
                    return (
                        <div
                            key={b.classification}
                            data-testid={`csc-comparison-row-${b.classification}`}
                            className={`rounded-2xl p-4 transition-colors ${isPrimary ? "bg-primary-k" : inRange ? "bg-primary-k/12" : "bg-surface"}`}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className={`text-sm font-bold ${isPrimary ? "text-white" : "text-primary-k"}`}>
                                        Level {b.classification}
                                        <span className={`ml-2 font-medium ${isPrimary ? "text-white/85" : "text-muted-k"}`}>{b.headline}</span>
                                    </div>
                                    <div className={`text-xs mt-0.5 ${isPrimary ? "text-white/70" : "text-muted-k"}`}>{b.plain}</div>
                                </div>
                                {isPrimary && (
                                    <span className="flex-none inline-flex items-center gap-1 rounded-full bg-gold text-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">
                                        You're likely here
                                    </span>
                                )}
                            </div>
                            <div className="mt-2.5 flex items-center gap-3">
                                <div className={`flex-1 h-2.5 rounded-full overflow-hidden ${isPrimary ? "bg-white/25" : "bg-surface-2"}`}>
                                    <div
                                        className={`h-full rounded-full ${isPrimary ? "bg-gold" : ""}`}
                                        style={{ width: `${w}%`, backgroundColor: isPrimary ? undefined : (isDark ? (inRange ? "#4FA8AE" : "rgba(79,168,174,0.45)") : (inRange ? "#0E2A47" : "rgba(14,42,71,0.35)")) }}
                                    />
                                </div>
                                <div className={`text-right whitespace-nowrap ${isPrimary ? "text-white" : "text-primary-k"}`}>
                                    <div className="text-sm font-bold tabular-nums">{formatAUD(b.annual_budget)}<span className={`text-xs font-normal ${isPrimary ? "text-white/70" : "text-muted-k"}`}>/yr</span></div>
                                    <div className={`text-[11px] tabular-nums ${isPrimary ? "text-white/70" : "text-muted-k"}`}>≈ {weekly(b.annual_budget)}/wk</div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="mt-4 text-xs text-muted-k">These are the yearly funded amounts. The government pays most; your share depends on your income.</p>
        </div>
    );
}

function TopDrivers({ drivers }) {
    if (!drivers?.length) return null;
    const domainLabel = (k) => ({
        self_care: "Self-care",
        iadl: "IADLs",
        cognition_behaviour: "Cognition and behaviour",
        safety_hospitalisation: "Safety",
        informal_support: "Informal support",
        home_environment: "Home environment",
        mood: "Mood",
    }[k] || k);
    return (
        <div className="rounded-3xl section-clay-soft border border-kindred p-6 sm:p-7" data-testid="csc-drivers">
            <div className="text-xs uppercase tracking-[0.18em] text-clay-k font-semibold mb-1">What drove this result</div>
            <p className="text-sm text-muted-k mb-4">These answers had the biggest effect on your band.</p>
            <div className="grid gap-3 sm:grid-cols-3">
                {drivers.map((d) => (
                    <div key={d.question_id} className="rounded-xl bg-surface border border-kindred p-4">
                        <div className="text-xs uppercase tracking-wider text-clay-k font-semibold">{domainLabel(d.domain)}</div>
                        <div className="text-base text-primary-k font-semibold mt-1.5">{d.answer}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function NextStepBlock({ result, current }) {
    // Branch A: gap up → LF-1 CTA
    if (result.branch === "A") {
        const runIdParam = `?csc_run_id=${encodeURIComponent(result.csc_run_id)}&primary=${result.classification.primary}&current=${current || ""}`;
        return (
            <div className="rounded-2xl border border-clay-k bg-surface p-6" data-testid="csc-next-step-a">
                <div className="text-primary-k font-medium">
                    Your daily-life answers suggest higher needs than Classification {current} typically covers.
                </div>
                <p className="text-sm text-muted-k mt-2">
                    This is a common reason to request a reassessment. Being under-classified is common and fixable.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                    <Link
                        to={`/ai-tools/reassessment-letter${runIdParam}`}
                        data-testid="csc-cta-lf1"
                        className="inline-flex items-center gap-2 bg-primary-k text-white text-sm font-medium rounded-full px-4 py-2 hover:bg-[#091D33]"
                    >
                        Draft a reassessment letter <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </div>
        );
    }
    // Branch B: match or lower → save + reassure
    if (result.branch === "B") {
        return (
            <div className="rounded-2xl border border-kindred bg-surface p-6" data-testid="csc-next-step-b">
                <div className="text-primary-k font-medium">
                    Your answers line up with your current classification.
                </div>
                <p className="text-sm text-muted-k mt-2">
                    If the situation changes, run this again. This tool is designed to be re-used.
                </p>
            </div>
        );
    }
    // Branch C: no current classification → MAC
    return (
        <div className="rounded-2xl border border-kindred bg-surface p-6" data-testid="csc-next-step-c">
            <div className="text-primary-k font-medium">
                This is a starting point. The formal assessment is arranged through My Aged Care.
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
                <a
                    href="tel:1800200422"
                    data-testid="csc-cta-mac"
                    className="inline-flex items-center gap-2 bg-primary-k text-white text-sm font-medium rounded-full px-4 py-2 hover:bg-[#091D33]"
                >
                    Call My Aged Care on 1800 200 422
                </a>
            </div>
        </div>
    );
}

function AssessorBlock() {
    const [open, setOpen] = useState(false);
    const [data, setData] = useState(null);
    useEffect(() => {
        if (open && !data) {
            api.get("/public/csc/iat-domains").then(({ data }) => setData(data)).catch(() => setData({ domains: [], closing_copy: "" }));
        }
    }, [open, data]);
    return (
        <div className="rounded-2xl border border-kindred bg-surface" data-testid="csc-assessor-block">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="w-full flex items-center justify-between p-6 text-left"
                data-testid="csc-assessor-toggle"
            >
                <span className="font-medium text-primary-k">What the assessor will ask</span>
                {open ? <ChevronUp className="h-5 w-5 text-muted-k" /> : <ChevronDown className="h-5 w-5 text-muted-k" />}
            </button>
            {open && (
                <div className="px-6 pb-6">
                    {!data ? (
                        <div className="text-muted-k text-sm"><Loader2 className="inline h-4 w-4 animate-spin mr-1" /> Loading…</div>
                    ) : (
                        <>
                            <ul className="divide-y divide-kindred">
                                {data.domains.map((d) => (
                                    <li key={d.name} className="py-3">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                                                d.covered_by_csc === true || d.covered_by_csc === "yes"
                                                    ? "bg-[#6d907d]/20 text-[#3d6852]"
                                                    : d.covered_by_csc === "partly"
                                                        ? "bg-[#f5efe3] text-primary-k"
                                                        : "bg-surface-2 text-muted-k"
                                            }`}>
                                                {d.covered_by_csc === true || d.covered_by_csc === "yes" ? "Covered" : d.covered_by_csc === "partly" ? "Partly" : "Not covered"}
                                            </span>
                                            <span className="text-sm text-primary-k font-medium">{d.name}</span>
                                        </div>
                                        {d.notes && <div className="mt-1 text-xs text-muted-k pl-1">{d.notes}</div>}
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-4 text-sm text-muted-k italic">{data.closing_copy}</p>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// ============================================================================
// Result actions (§6.1 Actions row): Save as PDF + Email to self
// ============================================================================

function ResultActions({ result, onRerun }) {
    const [pdfLoading, setPdfLoading] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);
    const [emailSent, setEmailSent] = useState(false);
    const [emailError, setEmailError] = useState(null);

    const downloadPdf = async () => {
        setPdfLoading(true);
        try {
            const res = await api.post("/public/csc/pdf", { payload: result }, { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "classification_self_check.pdf";
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (e) {
            alert(e?.response?.data?.detail || "Could not generate PDF.");
        } finally {
            setPdfLoading(false);
        }
    };

    const emailToSelf = async () => {
        // Read the user's email from /auth/me (fast, cached).
        setEmailLoading(true);
        setEmailError(null);
        try {
            const me = await api.get("/auth/me");
            const to = me?.data?.email;
            if (!to) {
                setEmailError("Please sign in to email this result to yourself.");
                setEmailLoading(false);
                return;
            }
            await api.post("/public/csc/email", { payload: result, to });
            setEmailSent(true);
        } catch (e) {
            setEmailError(e?.response?.data?.detail || "Could not send email.");
        } finally {
            setEmailLoading(false);
        }
    };

    return (
        <div className="rounded-2xl border border-kindred bg-surface p-5" data-testid="csc-actions">
            <div className="text-xs uppercase tracking-[0.18em] text-muted-k font-semibold mb-3">What next?</div>
            <div className="grid gap-3 sm:grid-cols-3">
                {/* Save as PDF, teal */}
                <button
                    onClick={downloadPdf}
                    disabled={pdfLoading}
                    data-testid="csc-download-pdf"
                    className="inline-flex items-center justify-center gap-2 bg-primary-k text-white text-sm font-semibold rounded-full px-4 py-2.5 hover:bg-[#091D33] transition-colors disabled:opacity-60"
                >
                    {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Save as PDF
                </button>
                {/* Email to Self, gold */}
                <button
                    onClick={emailToSelf}
                    disabled={emailLoading || emailSent}
                    data-testid="csc-email-self"
                    className="inline-flex items-center justify-center gap-2 bg-gold text-white text-sm font-semibold rounded-full px-4 py-2.5 hover:brightness-95 transition-[filter] disabled:opacity-60"
                >
                    {emailLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                    {emailSent ? "Emailed" : "Email to self"}
                </button>
                {/* Run again, sage */}
                <button
                    onClick={onRerun}
                    data-testid="csc-rerun"
                    className="inline-flex items-center justify-center gap-2 bg-[#6d907d] text-white text-sm font-semibold rounded-full px-4 py-2.5 hover:bg-[#5c7c6b] transition-colors"
                >
                    <RefreshCcw className="h-4 w-4" />
                    Run again
                </button>
            </div>
            {emailError && <div className="text-xs text-clay-k mt-2" data-testid="csc-email-error">{emailError}</div>}
            {emailSent && <div className="text-xs text-[#6d907d] mt-2" data-testid="csc-email-sent">Check your inbox in a minute.</div>}
        </div>
    );
}

// ============================================================================
// Save this check + Saved checks list
// ============================================================================

function SaveCheckCard({ runId, onSaved }) {
    const [name, setName] = useState("");
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState(null);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await api.patch(`/public/csc/runs/${runId}`, { name: name.trim() || null, saved: true });
            setSaved(true);
            onSaved?.();
        } catch (e) {
            setError(e?.response?.data?.detail || "Could not save this check.");
        } finally {
            setSaving(false);
        }
    };

    if (saved) {
        return (
            <div className="rounded-2xl border border-[#6d907d]/40 bg-[#6d907d]/10 p-5" data-testid="csc-save-done">
                <div className="text-sm text-primary-k inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#6d907d]" /> Saved{name.trim() ? ` as “${name.trim()}”` : ""}. You'll find it under Your saved checks next time.
                </div>
            </div>
        );
    }

    return (
        <div className="rounded-2xl border border-kindred bg-surface p-5" data-testid="csc-save-card">
            <div className="text-sm font-semibold text-primary-k">Save this check</div>
            <p className="text-xs text-muted-k mt-1">Give it a name so you can compare it against a future run, e.g. after a fall or a hospital stay.</p>
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
                <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") save(); }}
                    placeholder="e.g. Mum, June 2026"
                    maxLength={120}
                    data-testid="csc-save-name"
                    className="flex-1 rounded-lg border border-kindred bg-surface px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ring-primary-k"
                />
                <button
                    onClick={save}
                    disabled={saving}
                    data-testid="csc-save-submit"
                    className="inline-flex items-center justify-center gap-2 bg-primary-k text-white text-sm font-semibold rounded-full px-5 py-2.5 hover:bg-[#091D33] transition-colors disabled:opacity-60"
                >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookmarkPlus className="h-4 w-4" />}
                    Save check
                </button>
            </div>
            {error && <div className="text-xs text-clay-k mt-2" data-testid="csc-save-error">{error}</div>}
        </div>
    );
}

function SavedChecksPanel({ checks, onReopen, onRerun, onDelete, busyId }) {
    const [open, setOpen] = useState(true);
    if (!checks?.length) return null;
    const bandLabel = (c) => (c?.range_low === c?.range_high ? `Classification ${c?.primary}` : `Classification ${c?.range_low}–${c?.range_high}`);
    return (
        <div className="mb-6 rounded-2xl border border-kindred bg-surface" data-testid="csc-saved-panel">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="w-full flex items-center justify-between p-5 text-left"
                data-testid="csc-saved-toggle"
            >
                <span className="font-semibold text-primary-k inline-flex items-center gap-2">
                    <FolderOpen className="h-4 w-4 text-muted-k" /> Your saved checks
                    <span className="text-xs font-medium text-muted-k bg-surface-2 rounded-full px-2 py-0.5">{checks.length}</span>
                </span>
                {open ? <ChevronUp className="h-5 w-5 text-muted-k" /> : <ChevronDown className="h-5 w-5 text-muted-k" />}
            </button>
            {open && (
                <div className="px-5 pb-5 space-y-2.5">
                    {checks.map((c) => (
                        <div key={c.csc_run_id} className="rounded-xl border border-kindred bg-surface-2 p-4" data-testid={`csc-saved-item-${c.csc_run_id}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="text-sm font-semibold text-primary-k truncate">{c.name || "Untitled check"}</div>
                                    <div className="text-xs text-muted-k mt-0.5">
                                        {bandLabel(c.classification)} · {c.created_at ? new Date(c.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : ""}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => onReopen(c)}
                                        data-testid={`csc-saved-reopen-${c.csc_run_id}`}
                                        className="text-xs font-medium text-primary-k border border-kindred rounded-full px-3 py-1.5 hover:bg-kindred transition-colors"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => onRerun(c)}
                                        data-testid={`csc-saved-rerun-${c.csc_run_id}`}
                                        className="text-xs font-semibold text-white bg-[#6d907d] rounded-full px-3 py-1.5 hover:bg-[#5c7c6b] transition-colors"
                                    >
                                        Re-run
                                    </button>
                                    <button
                                        onClick={() => onDelete(c)}
                                        disabled={busyId === c.csc_run_id}
                                        data-testid={`csc-saved-delete-${c.csc_run_id}`}
                                        className="text-muted-k hover:text-clay-k transition-colors disabled:opacity-50 p-1.5"
                                        aria-label="Delete saved check"
                                    >
                                        {busyId === c.csc_run_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ============================================================================
// Wizard scaffolding, 3 guided steps (mirrors the Contribution Estimator).
// The 16 questions are grouped by theme; each step has its own brand accent,
// icon and light inline-SVG motif.
// ============================================================================

const CSC_STEPS = [
    { id: "care",   title: "Personal Care",         desc: "Getting through the day: washing, dressing, moving around and the bathroom.",                        Icon: Droplet,    accent: "#0E4D52", soft: "#E9F2F1", motif: "rings", from: 0, to: 4 },
    { id: "home",   title: "Everyday Tasks",         desc: "Running the home: meals, cleaning, medications, shopping and getting out and about.",                 Icon: Home,       accent: "#4E6E54", soft: "#ECF1EA", motif: "waves", from: 4, to: 9 },
    { id: "health", title: "Health, Mind & Safety",  desc: "Memory and mood, recent falls or hospital visits, the home itself, and the support already around.", Icon: HeartPulse, accent: "#A5512B", soft: "#F7ECE3", motif: "pie",   from: 9, to: 16 },
];

function CscStepArt({ accent, variant }) {
    return (
        <svg className="pointer-events-none absolute -top-10 -right-6 h-44 w-44 opacity-[0.12]" viewBox="0 0 200 200" aria-hidden="true">
            {variant === "rings" && (
                <g fill="none" stroke={accent} strokeWidth="11">
                    <circle cx="122" cy="82" r="66" />
                    <circle cx="122" cy="82" r="40" />
                    <circle cx="122" cy="82" r="15" fill={accent} stroke="none" />
                </g>
            )}
            {variant === "waves" && (
                <g fill="none" stroke={accent} strokeWidth="10" strokeLinecap="round">
                    <path d="M40 60 q30 -26 60 0 t60 0" />
                    <path d="M40 100 q30 -26 60 0 t60 0" />
                    <path d="M40 140 q30 -26 60 0 t60 0" />
                </g>
            )}
            {variant === "pie" && (
                <g>
                    <circle cx="122" cy="82" r="60" fill="none" stroke={accent} strokeWidth="10" />
                    <path d="M122 82 L122 22 A60 60 0 0 1 175 110 Z" fill={accent} />
                </g>
            )}
        </svg>
    );
}

function CscWizardStepper({ step, setStep }) {
    return (
        <div className="mb-5" data-testid="csc-stepper">
            <div className="flex items-center">
                {CSC_STEPS.map((s, i) => {
                    const done = i < step;
                    const active = i === step;
                    const Icon = s.Icon;
                    return (
                        <React.Fragment key={s.id}>
                            <button
                                type="button"
                                onClick={() => setStep(i)}
                                data-testid={`csc-step-${s.id}`}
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
                                    <span className="block text-sm font-semibold" style={{ color: done || active ? s.accent : "#6b6459" }}>{s.title}</span>
                                </span>
                            </button>
                            {i < CSC_STEPS.length - 1 && (
                                <span className="mx-2 sm:mx-3 h-[3px] flex-1 rounded-full" style={{ backgroundColor: "#E9E3D8" }}>
                                    <span className="block h-full rounded-full transition-all duration-500" style={{ width: i < step ? "100%" : "0%", backgroundColor: s.accent }} />
                                </span>
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
}

// ============================================================================
// Main
// ============================================================================

export default function ClassificationCheck() {
    const { isDark } = useTheme();
    const access = useToolAccess();
    const { user } = useAuth();
    // CONV-1 D2: a logged-in Free member runs the metered Classification Self-Check in-app.
    const isFreeTier = !!user && user.access_state === "free";
    const personaBundle = usePersona();
    const { active: activeParticipant } = useParticipants();
    // Persona resolution priority: ?persona= querystring (test/preview) →
    // account bundle → default caregiver.
    let personaFromQs = null;
    if (typeof window !== "undefined") {
        const p = new URLSearchParams(window.location.search).get("persona");
        if (p === "participant" || p === "caregiver") personaFromQs = p;
    }
    const persona = personaFromQs
        || (personaBundle?.persona === "participant" ? "participant" : "caregiver");

    // Answers keyed by question id. null == unanswered.
    const [answers, setAnswers] = useState(() => Object.fromEntries(CSC_QUESTIONS.map((q) => [q.id, null])));
    const [current, setCurrent] = useState("");
    const [resumed, setResumed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [bands, setBands] = useState([]);
    const [savedChecks, setSavedChecks] = useState([]);
    const [savedBusyId, setSavedBusyId] = useState(null);
    const [step, setStep] = useState(0);
    const hydratedRef = useRef(false);
    const resultRef = useScrollToResult(result);
    // Meta Pixel: fire ToolComplete once when a result is shown (no params, no user data).
    const toolCompleteRef = useRef(false);
    useEffect(() => {
        if (result && !toolCompleteRef.current) { toolCompleteRef.current = true; trackToolComplete(); }
        else if (!result) { toolCompleteRef.current = false; }
    }, [result]);
    const wizardRef = useRef(null);
    const firstWizardRender = useRef(true);
    useEffect(() => {
        if (firstWizardRender.current) { firstWizardRender.current = false; return; }
        wizardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [step]);

    // Load the user's saved checks (signed-in, paid). Silent on failure.
    const loadSavedChecks = React.useCallback(() => {
        if (access !== "allowed") return;
        api.get("/public/csc/runs")
            .then(({ data }) => setSavedChecks(data?.runs || []))
            .catch(() => { /* not signed in / none yet */ });
    }, [access]);
    useEffect(() => { loadSavedChecks(); }, [loadSavedChecks]);

    // Load the authoritative 8-band table (for the comparison visual).
    useEffect(() => {
        let cancelled = false;
        api.get("/public/csc/bands")
            .then(({ data }) => { if (!cancelled) setBands(data?.bands || []); })
            .catch(() => { if (!cancelled) setBands([]); });
        return () => { cancelled = true; };
    }, []);

    // Prefill "current classification" from the active participant's profile.
    useEffect(() => {
        const pc = activeParticipant?.classification;
        if (pc && !current && !resumed) setCurrent(String(pc));
    }, [activeParticipant?.classification]);

    const answered = useMemo(() => Object.values(answers).filter((v) => v !== null).length, [answers]);
    const allDone = answered === CSC_QUESTIONS.length;

    // ---- Auto-save to localStorage on every answer/step change ----
    useEffect(() => {
        if (result || !hydratedRef.current) return;
        try {
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ answers, current, persona, step, ts: new Date().toISOString() }));
        } catch { /* ignore quota */ }
    }, [answers, current, persona, step, result]);

    // ---- Resume on mount: restore answers AND the step the user left off on ----
    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            if (raw) {
                const draft = JSON.parse(raw);
                const draftAnswered = draft?.answers ? Object.values(draft.answers).filter((v) => v !== null).length : 0;
                if (draftAnswered > 0) {
                    setAnswers({ ...answers, ...draft.answers });
                    setCurrent(draft.current || "");
                    if (Number.isInteger(draft.step)) setStep(Math.min(Math.max(draft.step, 0), CSC_STEPS.length - 1));
                    setResumed(true);
                }
            }
        } catch { /* ignore */ }
        hydratedRef.current = true;
    }, []);

    const setAnswer = (qid, value) => {
        setAnswers((prev) => ({ ...prev, [qid]: value }));
        setResumed(false);
    };

    const resetDraft = () => {
        try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* noop */ }
        setAnswers(Object.fromEntries(CSC_QUESTIONS.map((q) => [q.id, null])));
        setCurrent("");
        setStep(0);
        setResumed(false);
        setResult(null);
    };

    const submit = async (overrideAnswers, overrideCurrent) => {
        const useAnswers = overrideAnswers || answers;
        const useCurrent = overrideCurrent !== undefined ? overrideCurrent : current;
        setLoading(true);
        setError(null);
        try {
            const { data } = await api.post("/public/csc/run", {
                persona,
                current_classification: useCurrent ? parseInt(useCurrent) : null,
                answers: useAnswers,
            });
            setResult(data);
            try {
                window.localStorage.setItem(LATEST_KEY, JSON.stringify(data));
                window.localStorage.removeItem(DRAFT_KEY);
            } catch { /* noop */ }
        } catch (e) {
            setError(e?.response?.data?.detail?.message || "Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    // ---- Saved checks: re-open (edit), re-run, delete ----
    const reopenCheck = (check) => {
        const base = Object.fromEntries(CSC_QUESTIONS.map((q) => [q.id, null]));
        setAnswers({ ...base, ...(check.answers || {}) });
        setCurrent(check.current_classification ? String(check.current_classification) : "");
        setResult(null);
        setResumed(false);
        setError(null);
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const rerunCheck = (check) => {
        const base = Object.fromEntries(CSC_QUESTIONS.map((q) => [q.id, null]));
        const merged = { ...base, ...(check.answers || {}) };
        const cur = check.current_classification ? String(check.current_classification) : "";
        setAnswers(merged);
        setCurrent(cur);
        setResumed(false);
        submit(merged, cur);
    };

    const deleteCheck = async (check) => {
        setSavedBusyId(check.csc_run_id);
        try {
            await api.delete(`/public/csc/runs/${check.csc_run_id}`);
            setSavedChecks((prev) => prev.filter((c) => c.csc_run_id !== check.csc_run_id));
        } catch { /* noop */ } finally {
            setSavedBusyId(null);
        }
    };

    // ---- Access gate ----
    if (access === "loading") return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolClassification} jsonLd={_toolJsonLd(SEO.toolClassification)} />
            <MarketingHeader />
            <div className="mx-auto max-w-4xl px-6 py-20 flex items-center justify-center text-muted-k"><Loader2 className="h-5 w-5 animate-spin" /></div>
            <ToolRelatedLinks slug="classification-self-check" />
            <Footer />
        </div>
    );
    if (access === "blocked" && !isFreeTier) return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolClassification} jsonLd={_toolJsonLd(SEO.toolClassification)} />
            <MarketingHeader />
            <ToolHero toolKey="classification-self-check" wide />
                        <HcpBridgeLine className="mt-4" />
            <ToolGate toolKey="classification-self-check"><ScreenshotStatement /></ToolGate>
            <ClassificationSampleResult />
            <ToolWalkthroughVideo slug="classification-self-check" />
            <section className="max-w-5xl mx-auto px-4 sm:px-8"><ToolExplainer toolKey="classification-self-check" /></section>
            <ToolRelatedLinks slug="classification-self-check" />
            <Footer />
        </div>
    );

    const intro = persona === "participant"
        ? "Answer 16 quick questions about your daily life. We'll estimate your likely classification band, flag whether your needs have shifted, and show what to prepare for a reassessment."
        : "Answer 16 quick questions about the daily life of the person you care for. We'll estimate their likely classification band, flag whether their needs have shifted, and show what to prepare for a reassessment.";

    const openerCopy = persona === "participant"
        ? "Some of these questions can be hard to sit with. Take your time. There is no wrong answer."
        : "These questions can be hard to sit with. Take your time. There is no wrong answer.";

    const currentLabel = persona === "participant"
        ? "What's your current classification, if you know it?"
        : "What's their current classification, if you know it?";

    const ctaLabel = allDone
        ? "See my result"
        : answered > 0
            ? `${answered} of ${CSC_QUESTIONS.length} done. Keep going.`
            : `Answer all ${CSC_QUESTIONS.length} questions to see your result.`;

    // ---- Wizard step slicing ----
    const stepDef = CSC_STEPS[step];
    const StepIcon = stepDef.Icon;
    const stepQuestions = CSC_QUESTIONS.slice(stepDef.from, stepDef.to);
    const isLastStep = step === CSC_STEPS.length - 1;
    const goNext = () => setStep((s) => Math.min(s + 1, CSC_STEPS.length - 1));
    const goBack = () => setStep((s) => Math.max(s - 1, 0));

    return (
        <div className="min-h-screen bg-kindred">
            <SeoHead {...SEO.toolClassification} jsonLd={_toolJsonLd(SEO.toolClassification)} />
            <MarketingHeader />
            <ToolHero toolKey="classification-self-check" wide />
                        <HcpBridgeLine className="mt-4" />
            <section className="mx-auto max-w-[1720px] px-6 pt-2 pb-4">
                <p className="text-base text-primary-k font-medium leading-relaxed max-w-5xl">{intro}</p>
                {isFreeTier && (
                    <div className="mt-3 max-w-5xl">
                        <FreeAllowanceBadge tool="CLASSIFICATION_CHECK" noun="classification check" nounPlural="classification checks" refreshKey={step} />
                    </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2.5" data-testid="csc-meta-chips">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-kindred px-3 py-1.5 text-sm font-medium text-primary-k">
                        <Clock className="h-4 w-4 text-muted-k" /> About 5 minutes
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-kindred px-3 py-1.5 text-sm font-medium text-primary-k">
                        <Save className="h-4 w-4 text-muted-k" /> Saved as you go
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-kindred px-3 py-1.5 text-sm font-medium text-primary-k">
                        <Info className="h-4 w-4 text-muted-k" /> Informational only
                    </span>
                </div>
                <p className="mt-3 text-sm text-muted-k max-w-3xl">
                    Only the My Aged Care Integrated Assessment Tool (IAT) determines your official classification.
                </p>
            </section>

            {!result && (
                <section className="mx-auto max-w-[1720px] px-6 pb-20">
                    <SavedChecksPanel
                        checks={savedChecks}
                        onReopen={reopenCheck}
                        onRerun={rerunCheck}
                        onDelete={deleteCheck}
                        busyId={savedBusyId}
                    />

                    {/* Sticky overall progress + wizard stepper */}
                    <div className="sticky top-16 z-30 -mx-6 px-6 py-4 bg-kindred/95 backdrop-blur-sm border-b border-kindred mb-6" data-testid="csc-progress-sticky">
                        <ProgressBar answered={answered} total={CSC_QUESTIONS.length} />
                        <CscWizardStepper step={step} setStep={setStep} />
                    </div>

                    {/* Resume banner */}
                    {resumed && (
                        <div className="mb-5 p-3 rounded-lg bg-surface-2 border border-kindred flex items-center justify-between" data-testid="csc-resumed">
                            <div className="text-sm text-primary-k inline-flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 text-[#6d907d]" /> We picked up where you left off.
                            </div>
                            <button onClick={resetDraft} className="text-xs text-clay-k inline-flex items-center gap-1" data-testid="csc-restart">
                                <RefreshCcw className="h-3 w-3" /> Start over
                            </button>
                        </div>
                    )}

                    {/* Current step card */}
                    <div
                        ref={wizardRef}
                        data-testid="csc-quiz"
                        className="relative overflow-hidden bg-surface border rounded-3xl p-6 sm:p-8 scroll-mt-44 shadow-sm"
                        style={{ borderColor: isDark ? "rgba(165,81,43,0.55)" : `${stepDef.accent}2E` }}
                    >
                        <CscStepArt accent={stepDef.accent} variant={stepDef.motif} />

                        {/* Step header */}
                        <div className="relative flex items-start gap-4 mb-6" data-testid={`csc-step-head-${stepDef.id}`}>
                            <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl text-white shadow" style={{ backgroundColor: stepDef.accent }}>
                                <StepIcon className="h-7 w-7" />
                            </span>
                            <div className="min-w-0">
                                <div className="text-[0.68rem] font-semibold uppercase tracking-[0.18em]" style={{ color: isDark ? "#E8956B" : stepDef.accent }}>Step {step + 1} of {CSC_STEPS.length}</div>
                                <h2 className="font-heading text-2xl sm:text-3xl text-primary-k tracking-tight leading-tight">{stepDef.title}</h2>
                                <p className="mt-1 text-sm text-muted-k leading-snug">{stepDef.desc}</p>
                            </div>
                        </div>

                        {/* Step 1 preamble: current classification + warm opener */}
                        {step === 0 && (
                            <div className="relative mb-6 pb-6 border-b border-kindred">
                                <label className="block text-sm font-medium text-primary-k mb-2">{currentLabel} <span className="text-muted-k font-normal">(Optional)</span></label>
                                <select
                                    value={current}
                                    onChange={(e) => setCurrent(e.target.value)}
                                    data-testid="csc-current"
                                    className="w-full sm:max-w-md rounded-lg border border-kindred bg-surface px-3 py-2.5 focus:outline-none focus:ring-2 ring-primary-k"
                                >
                                    <option value="">Not sure or not yet assessed</option>
                                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{`Classification ${n}`}</option>)}
                                </select>
                                {activeParticipant?.classification && String(activeParticipant.classification) === current && (
                                    <p className="mt-2 text-xs text-sage inline-flex items-center gap-1.5" data-testid="csc-current-prefilled">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Prefilled from {activeParticipant.name || "your profile"}. Change it if it&apos;s out of date.
                                    </p>
                                )}
                                <p className="mt-4 text-sm text-muted-k italic">{openerCopy}</p>
                            </div>
                        )}

                        {/* Questions for this step */}
                        <div className="relative space-y-5">
                            {stepQuestions.map((q, i) => (
                                <QuestionCard
                                    key={q.id}
                                    index={stepDef.from + i}
                                    question={q}
                                    persona={persona}
                                    value={answers[q.id]}
                                    onChange={(v) => setAnswer(q.id, v)}
                                />
                            ))}
                        </div>

                        {/* Wizard navigation */}
                        <div className="relative mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={goBack}
                                disabled={step === 0}
                                data-testid="csc-wizard-back"
                                className="inline-flex items-center justify-center gap-2 rounded-full border border-primary-k/30 bg-primary-k/10 px-5 py-3 text-sm font-semibold text-primary-k hover:bg-primary-k/15 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ArrowLeft className="h-4 w-4" /> Back
                            </button>
                            {!isLastStep ? (
                                <button
                                    type="button"
                                    onClick={goNext}
                                    data-testid="csc-wizard-next"
                                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white transition-colors hover:brightness-95"
                                    style={{ backgroundColor: stepDef.accent }}
                                >
                                    Next: {CSC_STEPS[step + 1].title} <ArrowRight className="h-4 w-4" />
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => submit()}
                                    disabled={!allDone || loading}
                                    data-testid="csc-submit"
                                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-full bg-primary-k px-6 py-3 text-sm font-semibold text-white hover:bg-[#091D33] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                    {loading ? "Scoring…" : ctaLabel}
                                </button>
                            )}
                        </div>

                        {isLastStep && !allDone && (
                            <div className="relative mt-3 flex items-center justify-center gap-2 rounded-lg bg-gold/10 border border-gold/30 px-4 py-2.5 text-sm text-primary-k font-medium" data-testid="csc-cta-help">
                                <Info className="h-4 w-4 text-clay-k flex-none" />
                                {answered === 0
                                    ? "Answer all 16 questions to see your result."
                                    : `Almost there, ${CSC_QUESTIONS.length - answered} question${CSC_QUESTIONS.length - answered === 1 ? "" : "s"} still to answer. Use Back to find any you missed.`}
                            </div>
                        )}
                        {error && <div className="relative mt-2 text-sm text-clay-k text-center" data-testid="csc-error">{error}</div>}
                    </div>
                </section>
            )}

            {result && (
                <section ref={resultRef} className="mx-auto max-w-[1720px] px-6 pb-20 space-y-5 animate-fade-up scroll-mt-20" data-testid="csc-result">
                    <ProfileHeader result={result} current={current} bands={bands} />
                    <WaylySummary result={result} bands={bands} persona={persona} />
                    <ClassificationComparison result={result} bands={bands} />
                    <TopDrivers drivers={result.top_drivers} />
                    <NextStepBlock result={result} current={current} />
                    <ResultActions result={result} onRerun={resetDraft} />
                    <SaveCheckCard runId={result.csc_run_id} onSaved={loadSavedChecks} />
                    <AssessorBlock />
                    <div className="rounded-2xl border border-kindred bg-surface-2 p-5 text-sm text-muted-k" data-testid="csc-repeat-nudge">
                        This isn&apos;t a one-time answer. Run this again after a fall, a hospital stay, a new diagnosis, or a carer change.
                    </div>
                    <div className="flex flex-wrap justify-end items-center gap-3 pt-4">
                        <ReportIssueButton variant="inline" toolName="Classification Self-Check" toolLabel="Classification Level Checker" toolOutput={result} />
                    </div>
                    <p className="text-xs text-muted-k text-center pt-2">
                        Payload version <code>{result.schema_version}</code>. Budgets sourced from <code>{result.classification.budget_source_version}</code>.
                    </p>
                </section>
            )}

            <ToolWalkthroughVideo slug="classification-self-check" />
            <section className="max-w-5xl mx-auto px-4 sm:px-8">
                <ToolExplainer toolKey="classification-self-check" />
            </section>
            <ToolRelatedLinks slug="classification-self-check" />
            <Footer />
        </div>
    );
}
