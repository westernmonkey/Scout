import { CANONICAL_FIELDS, type FieldKey, type UserProfile } from "./field-schema.js";
import type { DetectedField, FillBucket, MatchedField } from "./types.js";

const CONFIDENCE_AUTOFILL = 0.72;
const CONFIDENCE_REVIEW = 0.45;

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenOverlap(a: string, b: string): number {
  const ta = new Set(normalize(a).split(" ").filter(Boolean));
  const tb = new Set(normalize(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.max(ta.size, tb.size);
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}

function fuzzyScore(a: string, b: string): number {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  const overlap = tokenOverlap(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  const lev = 1 - levenshtein(na, nb) / maxLen;
  return Math.max(overlap, lev * 0.85);
}

const GH_FIELD_NAMES: Record<string, FieldKey> = {
  first_name: "firstName",
  last_name: "lastName",
  email: "email",
  phone: "phone",
  location: "city",
};

function profileValue(profile: UserProfile, key: FieldKey): string {
  const p = profile.personal;
  const w = profile.workAuthorization;
  const e = profile.eeo;
  const map: Partial<Record<FieldKey, string>> = {
    firstName: p.firstName,
    lastName: p.lastName,
    preferredName: p.preferredName || p.firstName,
    email: p.email,
    phone: p.phone,
    addressLine1: p.addressLine1,
    addressLine2: p.addressLine2,
    city: p.city,
    state: p.state,
    zip: p.zip,
    country: p.country,
    linkedin: p.linkedin,
    portfolio: p.portfolio,
    website: p.website,
    workAuthorization: w.authorized,
    requiresSponsorship: w.requiresSponsorship,
    willingToRelocate: w.willingToRelocate,
    startDate: w.startDate,
    salaryExpectation: w.salaryExpectation,
    howDidYouHear: w.howDidYouHear,
    raceEthnicity: e.raceEthnicity,
    gender: e.gender,
    veteranStatus: e.veteranStatus,
    disabilityStatus: e.disabilityStatus,
    pronouns: e.pronouns,
    skills: profile.skills.join(", "),
    coverLetter: profile.customAnswers["coverLetter"] ?? "",
  };
  return map[key] ?? "";
}

export function matchField(field: DetectedField, profile: UserProfile): MatchedField | null {
  if (field.isFile) {
    return {
      field,
      profileKey: "resumeFile",
      value: profile.resume.fileName,
      confidence: field.label.toLowerCase().includes("resume") ? 0.95 : 0.5,
      bucket: "review",
      reason: "file upload requires user confirmation",
    };
  }

  const signals = [
    field.label,
    field.ariaLabel,
    field.placeholder,
    field.name,
    field.section,
  ].filter(Boolean).join(" ");

  const ghKey = field.name ? GH_FIELD_NAMES[field.name] : undefined;
  if (ghKey) {
    const value = profileValue(profile, ghKey);
    if (value) {
      return {
        field,
        profileKey: ghKey,
        value,
        confidence: 0.98,
        bucket: "autofill",
        reason: `greenhouse field name ${field.name}`,
      };
    }
  }

  let bestKey: FieldKey | null = null;
  let bestScore = 0;
  let bestReason = "";

  for (const def of CANONICAL_FIELDS) {
    if (def.sensitive && !profile.eeo.enabled) continue;

    let score = 0;
    for (const label of def.labels) {
      score = Math.max(score, fuzzyScore(signals, label));
    }
    if (def.autocomplete?.length && field.autocomplete) {
      if (def.autocomplete.includes(field.autocomplete)) score = Math.max(score, 0.95);
    }
    if (def.inputTypes?.includes(field.inputType)) score = Math.max(score, 0.6);

    if (score > bestScore) {
      bestScore = score;
      bestKey = def.key;
      bestReason = `matched label "${signals.slice(0, 40)}" -> ${def.key}`;
    }
  }

  if (!bestKey || bestScore < CONFIDENCE_REVIEW) return null;

  const value = profileValue(profile, bestKey);
  if (!value && bestKey !== "resumeFile") return null;

  let bucket: FillBucket = "ignore";
  if (bestScore >= CONFIDENCE_AUTOFILL) bucket = "autofill";
  else if (bestScore >= CONFIDENCE_REVIEW) bucket = "review";

  // Free-text essay questions should never autofill silently
  if (field.isTextarea && bestScore < 0.9) bucket = "review";

  return {
    field,
    profileKey: bestKey,
    value,
    confidence: bestScore,
    bucket,
    reason: bestReason,
  };
}

export function buildMatches(fields: DetectedField[], profile: UserProfile): {
  matched: MatchedField[];
  unmatched: DetectedField[];
  review: MatchedField[];
} {
  const matched: MatchedField[] = [];
  const review: MatchedField[] = [];
  const matchedIds = new Set<string>();

  for (const field of fields) {
    const m = matchField(field, profile);
    if (!m) continue;
    matchedIds.add(field.id);
    if (m.bucket === "autofill") matched.push(m);
    else if (m.bucket === "review") review.push(m);
  }

  const unmatched = fields.filter((f) => !matchedIds.has(f.id));
  return { matched, unmatched, review };
}
