// Wayly punctuation rule: AI-generated copy must never contain em dashes or en
// dashes (and long spaced hyphens read like dashes too). This mirrors the
// mobile helper at mobile/src/utils/format.ts (sanitizeAI) so both platforms
// clean AI output identically, catching anything that slips past the server
// prompts. Use it on ANY text that originates from an LLM before rendering.
export function sanitizeAI(text) {
    if (!text) return "";
    return String(text)
        .replace(/\s*[–—]\s*/g, ", ")   // en/em dash (optionally spaced) -> ", "
        .replace(/\s+-\s+/g, ", ")       // spaced hyphen (reads like a dash) -> ", "
        .replace(/\s*,\s*,\s*/g, ", ")   // collapse accidental double commas
        .replace(/\s+,/g, ",");          // tidy a stray space before a comma
}

export default sanitizeAI;
