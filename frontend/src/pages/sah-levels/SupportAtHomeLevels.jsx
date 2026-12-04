import React from "react";
import { Link } from "react-router-dom";
import MarketingHeader from "@/components/MarketingHeader";
import Footer from "@/components/Footer";import SeoHubLinks from "@/components/SeoHubLinks";
import SeoHead from "@/seo/SeoHead";
import HcpBridgeLine from "@/components/HcpBridgeLine";
import { SUPPORT_AT_HOME_LEVELS, LEVELS_EFFECTIVE_DATE, LEVELS_LAST_CHECKED } from "@/data/supportAtHomeLevels";
import { ArrowRight, Calculator, ClipboardCheck, FileSearch } from "lucide-react";

/**
 * Support at Home Levels hub, primary landing for the classification cluster.
 * Targets the "support at home levels" keyword family (one of the highest-volume
 * AU aged-care queries). Schemas: CollectionPage + Article + FAQPage + ItemList.
 */
export default function SupportAtHomeLevels() {
    const path = "/support-at-home-levels";
    const itemList = {
        "@type": "ItemList",
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        numberOfItems: SUPPORT_AT_HOME_LEVELS.length,
        itemListElement: SUPPORT_AT_HOME_LEVELS.map((l, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            url: `https://wayly.com.au${path}/${l.slug}`,
            name: l.title,
        })),
    };
    const faqs = [
        { q: "How many Support at Home levels are there?", a: "Eight ongoing classifications run from Level 1 to Level 8, with annual funding from $11,031.56 at Level 1 to $80,294.00 at Level 8 (effective 1 October 2026). Four extra transitioned levels exist for people who moved across from a Home Care Package." },
        { q: "Who decides which Support at Home level you are on?", a: "An assessor through the Single Assessment System, using the Integrated Assessment Tool. You start the process by calling My Aged Care on 1800 200 422. The assessor visits at home or in hospital, looks at daily tasks, mobility, health and goals, and recommends a classification." },
        { q: "Can my Support at Home level change?", a: "Yes. If needs grow you can request a support plan review through My Aged Care. The Support at Home Classification Level Checker helps you decide whether to ask for one, and Aged Care Letters & Follow-ups drafts the formal request." },
        { q: "Are these levels paid quarterly or annually?", a: "Each level's annual budget is paid as a quarterly budget. You get the full quarter's amount at the start of the quarter, with 10% set aside for care management." },
        { q: "What happens to unspent funding at the end of a quarter?", a: "You can carry over the higher of $1,000 or 10% of the quarterly budget to the next quarter. Anything above that is returned to the system." },
    ];
    const faqLd = {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    };
    const articleLd = {
        "@type": "Article",
        headline: "Support at Home Levels, All 8 Classifications Explained",
        description: "The eight Support at Home classifications and what each funds, with the current annual and quarterly budgets effective 1 October 2026.",
        author: { "@type": "Person", name: "Wayly Editorial" },
        publisher: { "@type": "Organization", name: "Wayly", logo: { "@type": "ImageObject", url: "https://wayly.com.au/branding/png/wayly-mark-512.png" } },
        datePublished: "2026-02-05",
        dateModified: "2026-10-22",
        mainEntityOfPage: { "@type": "WebPage", "@id": `https://wayly.com.au${path}` },
    };
    return (
        <div className="min-h-screen bg-kindred">
            <SeoHead
                title="Support at Home Levels, All 8 Classifications Explained · Wayly"
                description="The eight Support at Home classifications side by side. Annual and quarterly funding for Level 1 through Level 8, who each level suits, and how to check yours."
                path={path}
                type="article"
                jsonLd={[articleLd, itemList, faqLd]}
            />
            <MarketingHeader />
            <main id="main-content">
            <main className="mx-auto max-w-7xl px-6 py-16">
                <span className="overline">Support at Home</span>
                <h1 className="font-heading text-4xl sm:text-5xl text-primary-k mt-3 tracking-tight">Support at Home Levels, All 8 Classifications Explained</h1>
                <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-k">
                    <span className="text-primary-k font-medium">Reviewed and Published by Wayly Editorial</span>
                    <span>Reviewed by: Confirmed</span>
                    <span>Published 5 February 2026</span>
                </div>
                <p className="mt-6 text-lg text-muted-k leading-relaxed max-w-3xl">
                    Support at Home has eight ongoing classifications. The level you are on decides the annual funding paid to your provider, which is then split into four quarterly budgets. Higher levels reflect higher care needs and cover more services, but the contribution rules and the 10% care management cap apply at every level. This guide sets out what each level looks like in practice.
                </p>
                <HcpBridgeLine className="mt-6 max-w-3xl" />

                <div className="mt-10 overflow-x-auto rounded-2xl border border-kindred bg-surface" data-testid="levels-table">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-1">
                        <span className="text-sm font-medium text-primary-k">All 8 classification budgets</span>
                        <span className="inline-flex items-center rounded-full bg-surface-2 px-3 py-1 text-xs text-muted-k" data-testid="levels-last-checked">Budgets effective {LEVELS_EFFECTIVE_DATE} · last checked {LEVELS_LAST_CHECKED}</span>
                    </div>
                    <table className="w-full text-left text-sm min-w-[900px]">
                        <thead className="bg-surface-2 text-primary-k">
                            <tr>
                                <th className="px-5 py-3 font-heading whitespace-nowrap w-24">Level</th>
                                <th className="px-5 py-3 font-heading whitespace-nowrap">Annual funding</th>
                                <th className="px-5 py-3 font-heading whitespace-nowrap">Quarterly budget</th>
                                <th className="px-5 py-3 font-heading hidden md:table-cell">Who it suits</th>
                                <th className="px-5 py-3 whitespace-nowrap w-24"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-kindred">
                            {SUPPORT_AT_HOME_LEVELS.map((l) => (
                                <tr key={l.slug} data-testid={`row-${l.slug}`}>
                                    <td className="px-5 py-4 font-medium text-primary-k whitespace-nowrap">Level {l.number}</td>
                                    <td className="px-5 py-4 tabular-nums whitespace-nowrap">${l.annual.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    <td className="px-5 py-4 tabular-nums whitespace-nowrap">${l.quarterly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    <td className="px-5 py-4 text-muted-k hidden md:table-cell">{l.suits.split(".")[0]}.</td>
                                    <td className="px-5 py-4 text-right whitespace-nowrap">
                                        <Link to={`${path}/${l.slug}`} className="text-primary-k underline inline-flex items-center gap-1">View <ArrowRight className="h-3 w-3" /></Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="mt-12 grid sm:grid-cols-3 gap-4">
                    <Link to="/ai-tools/classification-self-check" className="bg-surface border border-kindred rounded-2xl p-5 hover:border-primary-k transition-colors" data-testid="link-classification-tool">
                        <ClipboardCheck className="h-5 w-5 text-primary-k" />
                        <div className="font-heading text-lg text-primary-k mt-2">Support at Home Classification Level Checker</div>
                        <div className="text-sm text-muted-k mt-1">Seven questions to see if your parent&apos;s level still matches their needs.</div>
                    </Link>
                    <Link to="/ai-tools/budget-calculator" className="bg-surface border border-kindred rounded-2xl p-5 hover:border-primary-k transition-colors" data-testid="link-budget-tool">
                        <Calculator className="h-5 w-5 text-primary-k" />
                        <div className="font-heading text-lg text-primary-k mt-2">Support at Home Budget Calculator</div>
                        <div className="text-sm text-muted-k mt-1">See how your quarterly budget is being spent across the three streams.</div>
                    </Link>
                    <Link to="/ai-tools/statement-explainer" className="bg-surface border border-kindred rounded-2xl p-5 hover:border-primary-k transition-colors" data-testid="link-decoder-tool">
                        <FileSearch className="h-5 w-5 text-primary-k" />
                        <div className="font-heading text-lg text-primary-k mt-2">Support at Home Statement Explainer</div>
                        <div className="text-sm text-muted-k mt-1">Upload a monthly statement and Wayly flags anomalies in plain English.</div>
                    </Link>
                </div>

                <section className="mt-14" data-testid="hub-faqs">
                    <h2 className="font-heading text-2xl text-primary-k tracking-tight">Frequently Asked Questions</h2>
                    <div className="mt-5 space-y-4">
                        {faqs.map((f) => (
                            <div key={f.q} className="bg-surface border border-kindred rounded-xl p-5">
                                <div className="font-heading text-base text-primary-k">{f.q}</div>
                                <p className="text-sm text-muted-k mt-2 leading-relaxed">{f.a}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="mt-14" data-testid="hub-related">
                    <h2 className="font-heading text-xl text-primary-k tracking-tight">Related Guides</h2>
                    <ul className="mt-3 space-y-2 text-sm">
                        <li><Link className="text-primary-k underline" to="/resources/articles/wayly-classification-self-check-support-at-home-levels">Support at Home Classification Level Checker</Link></li>
                        <li><Link className="text-primary-k underline" to="/resources/articles/wayly-budget-calculator-support-at-home-quarterly-budget">Support at Home Budget Calculator: how the quarterly budget works</Link></li>
                        <li><Link className="text-primary-k underline" to="/resources/articles/support-at-home-costs-and-contributions">Support at Home costs and contributions</Link></li>
                        <li data-testid="hub-related-chsp"><Link className="text-primary-k underline" to="/chsp/vs-support-at-home">On CHSP, not Support at Home? See how the two programs compare</Link></li>
                    </ul>
                </section>

                <footer className="mt-12 pt-6 border-t border-kindred text-xs text-muted-k space-y-1" data-testid="hub-trust-footer">
                    <p>Last reviewed: 5 February 2026 · Budgets effective {LEVELS_EFFECTIVE_DATE}, last checked {LEVELS_LAST_CHECKED}</p>
                    <p>Sources: <a href="https://www.health.gov.au/our-work/support-at-home" className="underline" rel="noopener">health.gov.au, Support at Home</a> · <a href="https://www.myagedcare.gov.au/support-at-home" className="underline" rel="noopener">myagedcare.gov.au</a>. If you find an error, email <a href="mailto:support@wayly.com.au" className="underline">support@wayly.com.au</a>.</p>
                </footer>
            </main>
            </main>
            <SeoHubLinks exclude="/support-at-home-levels" />
            <Footer />
        </div>
    );
}
