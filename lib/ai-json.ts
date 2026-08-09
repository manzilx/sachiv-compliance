/**
 * Defensive JSON recovery for model output. Models fence, preamble and trail; this strips
 * the noise and returns null rather than throwing, so a bad response degrades to "no
 * classification" instead of a 500.
 */

export function parseJsonObject<T>(raw: string): T | null {
  if (!raw) return null;
  let candidate = raw.trim();

  // Strip markdown fences, with or without a language tag.
  candidate = candidate.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");

  // Take the outermost object: first { to last }.
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;

  try {
    const parsed = JSON.parse(candidate.slice(first, last + 1));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}
