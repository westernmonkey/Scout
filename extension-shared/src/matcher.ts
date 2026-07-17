import { CANONICAL_FIELDS, type FieldKey, type UserProfile } from "./field-schema.js";
import type { DetectedField, FillBucket, MatchedField } from "./types.js";

const CONFIDENCE_AUTOFILL = 0.72;
const CONFIDENCE_REVIEW = 0.45;

export interface LearnedPattern {
  questionPattern: string;
  answerValue: string;
  fieldType: "text" | "select" | "checkbox" | "radio";
  confidence: number;
  source: "vision-learned" | "manual";
  learnedAt: string;
}

function matchLearnedPattern(field: DetectedField, patterns: LearnedPattern[]): MatchedField | null {
  if (!patterns.length) return null;

  const signals = [field.label, field.ariaLabel, field.placeholder, field.name, field.section]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  for (const pattern of patterns) {
    try {
      const re = new RegExp(pattern.questionPattern, "i");
      if (re.test(signals)) {
        return {
          field,
          profileKey: "custom",
          value: pattern.answerValue,
          confidence: pattern.confidence,
          bucket: "autofill",
          reason: `learned pattern: ${pattern.questionPattern.slice(0, 30)}`,
        };
      }
    } catch {
      if (signals.includes(pattern.questionPattern.toLowerCase())) {
        return {
          field,
          profileKey: "custom",
          value: pattern.answerValue,
          confidence: pattern.confidence,
          bucket: "autofill",
          reason: `learned pattern (text): ${pattern.questionPattern.slice(0, 30)}`,
        };
      }
    }
  }

  return null;
}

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

function hasWordBoundaryMatch(haystack: string, needle: string): boolean {
  if (!needle) return false;
  // Require whole-token matches so "unit" does not hit "United", "age" ≠ "page", etc.
  const tokens = new Set(haystack.split(" ").filter(Boolean));
  const needleTokens = needle.split(" ").filter(Boolean);
  if (!needleTokens.length) return false;
  return needleTokens.every((t) => tokens.has(t));
}

function fuzzyScore(a: string, b: string): number {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  // Prefer phrase containment only when every needle token is a full word in haystack.
  // Raw includes() falsely maps addressLine2 "unit" → "United States…".
  if (hasWordBoundaryMatch(na, nb) || hasWordBoundaryMatch(nb, na)) {
    const shorter = Math.min(na.length, nb.length);
    const longer = Math.max(na.length, nb.length);
    return 0.85 + 0.1 * (shorter / longer);
  }
  const overlap = tokenOverlap(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  const lev = 1 - levenshtein(na, nb) / maxLen;
  return Math.max(overlap, lev * 0.85);
}

function yesNoFromProfileValue(value: string): string | null {
  const v = normalize(value);
  if (!v) return null;
  if (/\b(no|not|none|never|without)\b/.test(v)) return "No";
  if (/\b(yes|authorized|eligible|able)\b/.test(v)) return "Yes";
  return null;
}

function workAuthorizationStatusAnswer(profile: UserProfile): string {
  const authorized = yesNoFromProfileValue(profile.workAuthorization.authorized) === "Yes";
  const needsSponsorship = yesNoFromProfileValue(profile.workAuthorization.requiresSponsorship) === "Yes";
  if (!authorized) return "I am not currently authorized to work in the United States";
  if (needsSponsorship) {
    return "I am currently authorized to work in the United States but will require sponsorship";
  }
  return "I am authorized to work in the United States and do not require sponsorship";
}

function inferDropdownAnswer(signals: string, profile: UserProfile): string | null {
  const s = normalize(signals);
  if (!s) return null;

  if (/terms|conditions|privacy policy|consent|certify|acknowledge|truthful|background check|drug screen|drug test/.test(s)) {
    return "Yes";
  }
  if (/electronic|email address you have provided|job offer is extended|offer.*electronically|acceptable to you/.test(s)) {
    return "Yes";
  }
  if (/physician|licensed to practice medicine|sunshine act|md\b|dentist|chiropractor/.test(s)) {
    return "No";
  }
  if (
    /non-?compete|non-?disclosure|non-?solicitation|restrictive covenant|agreements? with (your )?(current|former) employer|prohibit or limit your employment/.test(
      s,
    )
  ) {
    return "No";
  }
  // Former/current employee / agency / family at employer — always No.
  if (
    /have you (ever )?worked|worked (for|at|here|there).*(before|previously|in the past|prior|agency|affiliate)|through a third-?party|former\s+employee|previous(ly)?\s+employ|current employees?|employee\s+of|subsidiar|family\s+member|household member|relative|conflict\s+of\s+interest|reporting.?line/.test(
      s,
    )
  ) {
    return "No";
  }
  if (/how did you hear|where did you hear|referral source|source of (this )?application|how did you find/.test(s)) {
    return profile.workAuthorization.howDidYouHear || "Company website";
  }
  if (/previously filled out an application|previously applied at this company|filled out an application at this company/.test(s)) {
    return "No";
  }
  if (/related to any person currently employed|related to.*employee at this company/.test(s)) {
    return "No";
  }
  if (/are you applying for|applying for:/.test(s)) {
    return profile.customAnswers["employmentType"] || "Internship";
  }
  if (/currently employed/.test(s) && !/ever worked|previously worked|worked for this company/.test(s)) {
    const hasCurrent = profile.workHistory.some((w) => w.current);
    return hasCurrent || profile.workHistory.length > 0 ? "Yes" : "No";
  }
  if (/ok to contact/.test(s)) return "Yes";
  if (/disclaimer|i have read and agree|privacy policy acknowledgement|privacy policy acknowledgment|acceptance/.test(s)) {
    return "Yes";
  }
  // Yes/No work-auth questions (Greenhouse) must beat the long combined status string.
  if (
    /are you (legally )?authorized|legally authorized to work|authorized to work in the united states|right\s+to\s+work|work\s+permit|eligible\s+to\s+work/.test(
      s,
    ) &&
    !/status|sponsorship|visa/.test(s)
  ) {
    return yesNoFromProfileValue(profile.workAuthorization.authorized) ?? "Yes";
  }
  if (/current work authorization status|work authorization status/.test(s)) {
    return workAuthorizationStatusAnswer(profile);
  }
  if (/gender identity|describe your gender|^gender$|\bgender\b/.test(s) && !/transgender/.test(s)) {
    return greenhouseGenderAnswer(profile.eeo.gender);
  }
  if (/sexual orientation/.test(s)) return "I don't wish to answer";
  if (/transgender/.test(s)) return "No";
  if (/hispanic|latino/.test(s)) return "No";
  if (/\brace\b|ethnicity|ethnic background/.test(s)) return profile.eeo.raceEthnicity || "Asian";
  if (/age\s*range|your\s+age|how\s+old/.test(s)) return profile.personal.ageRange || "18-20";
  if (/18\s+years|age\s+or\s+older|at\s+least\s+18/.test(s)) return "Yes";
  if (/sponsor|sponsorship|visa/.test(s)) return yesNoFromProfileValue(profile.workAuthorization.requiresSponsorship) === "Yes" ? "Yes" : "No";
  if (/authorized|right\s+to\s+work|work\s+permit|legally\s+work|eligible\s+to\s+work/.test(s)) {
    return yesNoFromProfileValue(profile.workAuthorization.authorized) ?? "Yes";
  }
  if (/veteran|military/.test(s)) {
    const vet = normalize(profile.eeo.veteranStatus || "");
    if (/not a protected veteran|i am not a protected veteran|not veteran|decline|wish to answer|no/.test(vet) || !vet) {
      return "I am not a protected veteran";
    }
    if (/protected veteran|identify as/.test(vet)) {
      return "I identify as one or more of the classifications of a protected veteran";
    }
    return profile.eeo.veteranStatus || "I am not a protected veteran";
  }
  if (/disab|handicap/.test(s)) {
    return greenhouseDisabilityAnswer(profile.eeo.disabilityStatus);
  }
  if (/phone device type|device type/.test(s)) return "Mobile";
  if (/phone country|country phone|country code/.test(s)) {
    return phoneCountryAnswer(profile.personal.country);
  }
  return null;
}

/** Greenhouse EEO uses Male/Female; profile may store Man/Woman. */
function greenhouseGenderAnswer(gender: string): string {
  const g = normalize(gender);
  if (!g || /decline|prefer not|wish to answer|not say/.test(g)) return "Decline To Self Identify";
  if (/^man$|^male$|masculine/.test(g)) return "Male";
  if (/^woman$|^female$|feminine/.test(g)) return "Female";
  if (/non.?binary|other/.test(g)) return gender;
  return gender || "Male";
}

/** Greenhouse CC-305 disability options use the full OFCCP wording. */
function greenhouseDisabilityAnswer(status: string): string {
  const d = normalize(status || "");
  if (/wish to answer|want to answer|decline|prefer not/.test(d)) {
    return "I do not want to answer";
  }
  if (
    !d
    || /do not have a disability|no disability|not disabled|^no$/.test(d)
  ) {
    return "No, I do not have a disability and have not had one in the past";
  }
  if (/have a disability|yes|^yes$/.test(d)) {
    return "Yes, I have a disability, or have had one in the past";
  }
  return status || "No, I do not have a disability and have not had one in the past";
}

function phoneCountryAnswer(country: string): string {
  const c = normalize(country || "united states");
  if (!c || /united states|usa|u s a|^us$/.test(c)) return "United States +1";
  return country || "United States +1";
}

function formatLocationAnswer(profile: UserProfile): string {
  const city = profile.personal.city?.trim() || "";
  const state = profile.personal.state?.trim() || "";
  const country = profile.personal.country?.trim() || "United States";
  if (!city) return "";
  const stateName =
    normalize(state) === "wi" || normalize(state) === "wisconsin"
      ? "Wisconsin"
      : state.length === 2
        ? state.toUpperCase()
        : state;
  // Greenhouse location autocomplete wants "City, State, Country".
  if (stateName) return `${city}, ${stateName}, ${country}`;
  return `${city}, ${country}`;
}

function parseWorkExperienceIndex(field: DetectedField, signals: string): number | null {
  if (typeof field.experienceIndex === "number" && field.experienceIndex >= 0 && field.experienceIndex < 10) {
    return field.experienceIndex;
  }
  const blobs = [signals, field.name, field.label, field.section].filter(Boolean).join(" ");
  if (/current\s+or\s+most\s+recent|most\s+recent\s+employer/i.test(blobs)) return 0;
  if (/(?:^|\s)(2nd|second)\s+previous/i.test(blobs)) return 1;
  if (/(?:^|\s)(3rd|third)\s+previous/i.test(blobs)) return 2;
  const ordinal = blobs.match(/(\d+)(?:st|nd|rd|th)\s+previous/i);
  if (ordinal?.[1]) {
    const n = Number(ordinal[1]);
    if (Number.isFinite(n) && n >= 2 && n <= 10) return n - 1;
  }
  const patterns = [
    /work\s*experience\s*(\d+)/i,
    /employment\s*(\d+)/i,
    /work[- ]?history\s*(\d+)/i,
    /workexperience[^0-9]{0,6}(\d+)/i,
    /experience\s+(\d+)\b/i,
    /job\s+(\d+)\b/i,
    /position\s+(\d+)\b/i,
    /\[(\d+)\]/,
    /_(\d+)_/,
  ];
  for (const re of patterns) {
    const m = blobs.match(re);
    if (!m?.[1]) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0 && n <= 10) return n - 1;
  }
  return null;
}

function formatMonthYear(date: string): string {
  const trimmed = date.trim();
  if (!trimmed) return "";
  const iso = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (iso) return `${iso[2]}/${iso[1]}`;
  const slash = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (slash) return `${slash[1].padStart(2, "0")}/${slash[2]}`;
  return trimmed;
}

function isWorkExperienceFieldLabel(label: string): boolean {
  const n = normalize(label);
  return (
    n === "job title" ||
    n === "company" ||
    n === "from" ||
    n === "to" ||
    n === "title" ||
    /role description|currently work here|currently work|employer|organization|company name|position title|work location|city and state|responsibilities|duties|from \(mm|to \(mm/.test(
      n,
    )
  );
}

function matchWorkExperienceField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  if (!profile.workHistory.length) return null;

  // Prefer the visible label — Workday names like company--workExperience--1 pollute matching.
  const label = normalize(field.label || field.ariaLabel || field.placeholder || "");
  const section = normalize(field.section || "");
  const s = normalize(signals);

  // Require a work-history section (or explicit detector ordinal). Bare "Company"/"Location"
  // elsewhere on the form must not steal personal/current-company matching.
  const inWorkExpContext =
    typeof field.experienceIndex === "number" ||
    /work experience|employment|my experience|job history|work history|employment history|previous employer|most recent employer|current or most recent/.test(
      section,
    ) ||
    /work experience|employment|my experience|job history|work history|employment history|previous employer|most recent employer|current or most recent/.test(
      s,
    );

  if (!inWorkExpContext) return null;
  if (
    !isWorkExperienceFieldLabel(label) &&
    !/job title|company|from|to|location|description|currently|title|duties|responsibilities|city and state/.test(label)
  ) {
    return null;
  }

  const idx =
    parseWorkExperienceIndex(field, section) ??
    parseWorkExperienceIndex(field, signals) ??
    parseWorkExperienceIndex(field, field.section || "") ??
    parseWorkExperienceIndex(field, field.name || "");

  // No silent default to entry 0 for unlabeled second blocks — that causes duplicate Exp fills.
  if (idx == null) return null;
  const entry = profile.workHistory[idx];
  if (!entry) return null;

  let value = "";

  if (/job title|position title|^title$/.test(label) && !/currently/.test(label)) value = entry.title;
  else if (/\bcompany\b|company name|employer|organization/.test(label)) value = entry.company;
  else if (/role description|description|responsibilities|duties/.test(label) && field.isTextarea) value = entry.description;
  else if (/from.*mm|from \(mm|^from$/.test(label) || (label === "from" && !/location/.test(label))) {
    value = formatMonthYear(entry.startDate);
  } else if (/to.*mm|to \(mm|^to$/.test(label) || (label === "to" && !/location/.test(label))) {
    value = entry.current ? "" : formatMonthYear(entry.endDate);
  } else if (/currently work here|current(ly)? work|i work here|present|currently employed/.test(label)) {
    value = entry.current ? "Yes" : "No";
  } else if (/\blocation\b|work location|city and state/.test(label)) value = entry.location;

  if (!value && !/currently work here|current(ly)? work|i work here|present/.test(label)) return null;

  return {
    field,
    profileKey: "workHistory",
    value,
    confidence: 0.93,
    bucket: "autofill",
    reason: `work experience mapping (${idx + 1})`,
  };
}

function parseEducationIndex(field: DetectedField, signals: string): number | null {
  const section = normalize(field.section || "");
  if (/college or university|university education/.test(section)) return 0;
  const blobs = [signals, field.name, field.label, field.section].filter(Boolean).join(" ");
  const patterns = [/education\s*(\d+)/i, /school\s*(\d+)/i, /degree\s*(\d+)/i, /\[(\d+)\]/, /_(\d+)_/];
  for (const re of patterns) {
    const m = blobs.match(re);
    if (!m?.[1]) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0 && n <= 10) return n - 1;
  }
  return null;
}

function matchEducationField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  if (!profile.education.length) return null;

  const label = normalize([field.label, field.ariaLabel, field.placeholder, field.name].join(" "));
  const section = normalize(field.section || "");
  const looksLikeEducation =
    /education|school|university|college|degree|discipline|major|field of study|gpa|course or major|name of college/.test(label) ||
    /education|college or university|high school|graduate school/.test(section);
  if (!looksLikeEducation) return null;

  const idx = parseEducationIndex(field, signals) ?? parseEducationIndex(field, section);
  const entryIndex = idx != null && profile.education[idx] ? idx : 0;
  const entry = profile.education[entryIndex];
  if (!entry) return null;

  let value = "";
  if (/school|university|college|institution|name of college/.test(label)) value = entry.school;
  else if (/degree/.test(label)) value = entry.degree;
  else if (/discipline|major|field of study|concentration|area of study|course or major/.test(label)) value = entry.major;
  else if (/gpa/.test(label)) value = entry.gpa;
  else if (/start/.test(label) && /year/.test(label)) value = yearOf(entry.startDate);
  else if (/start/.test(label) && /month/.test(label)) value = monthNameOf(entry.startDate);
  else if (/end|grad(uation)?/.test(label) && /year/.test(label)) value = yearOf(entry.endDate);
  else if (/end|grad(uation)?/.test(label) && /month/.test(label)) value = monthNameOf(entry.endDate);

  if (!value) return null;

  return {
    field,
    profileKey: "education",
    value,
    confidence: 0.93,
    bucket: "autofill",
    reason: `education mapping (${entryIndex + 1})`,
  };
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function yearOf(date: string): string {
  const m = date.trim().match(/(\d{4})/);
  return m ? m[1]! : "";
}

function monthNameOf(date: string): string {
  const iso = date.trim().match(/^\d{4}-(\d{2})/);
  const slash = date.trim().match(/^(\d{1,2})\//);
  const mm = iso?.[1] ?? slash?.[1];
  if (!mm) return "";
  const idx = Number(mm) - 1;
  return MONTH_NAMES[idx] ?? "";
}

function formatDateForForm(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${date.getFullYear()}`;
}

const GH_FIELD_NAMES: Record<string, FieldKey> = {
  first_name: "firstName",
  last_name: "lastName",
  email: "email",
  phone: "phone",
  location: "city",
};

/** Map Greenhouse / nested names like job_application[first_name] → FieldKey. */
export function resolveGreenhouseName(name: string): FieldKey | undefined {
  const n = name.trim().toLowerCase();
  if (!n) return undefined;
  if (GH_FIELD_NAMES[n]) return GH_FIELD_NAMES[n];
  const bracket = n.match(/\[(first_name|last_name|email|phone|location)\]/);
  if (bracket?.[1] && GH_FIELD_NAMES[bracket[1]]) return GH_FIELD_NAMES[bracket[1]];
  const bare = n.match(/(?:^|[_\-.[])(first_name|last_name|email|phone)(?:\]|$)/);
  if (bare?.[1] && GH_FIELD_NAMES[bare[1]]) return GH_FIELD_NAMES[bare[1]];
  return undefined;
}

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
    gender: greenhouseGenderAnswer(e.gender),
    veteranStatus: (() => {
      const vet = normalize(e.veteranStatus || "");
      if (!vet || /not a protected|not veteran|decline|wish to answer|^no$/.test(vet)) {
        return "I am not a protected veteran";
      }
      return e.veteranStatus;
    })(),
    disabilityStatus: greenhouseDisabilityAnswer(e.disabilityStatus),
    pronouns: e.pronouns,
    skills: profile.skills.join(", "),
    coverLetter: profile.customAnswers["coverLetter"] ?? "",
  };
  return map[key] ?? "";
}

function matchDateField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  const label = normalize([field.label, field.ariaLabel, field.placeholder, field.name].join(" "));
  const section = normalize(field.section || "");
  const looksLikeDateInput =
    field.inputType === "date" ||
    /mm\s*dd\s*yyyy|yyyy\s*mm\s*dd|date/.test(label) ||
    /date/.test(field.placeholder.toLowerCase());

  if (!looksLikeDateInput) return null;

  if (/birth|dob|date of birth/.test(label)) {
    const dob = profile.personal.dateOfBirth;
    if (!dob) return null;
    return {
      field,
      profileKey: "custom",
      value: dob,
      confidence: 0.96,
      bucket: "autofill",
      reason: "date of birth field",
    };
  }

  if (
    label === "date" ||
    /signature date|today|current date/.test(label) ||
    /self identification|self id|disability|voluntary|government|eeo/.test(section)
  ) {
    return {
      field,
      profileKey: "custom",
      value: formatDateForForm(new Date()),
      confidence: 0.94,
      bucket: "autofill",
      reason: "current date field",
    };
  }

  return null;
}

function matchPhoneField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  const label = normalize([field.label, field.ariaLabel, field.placeholder, field.name, field.section].join(" "));
  if (!/phone|mobile|telephone|cell|tel/.test(label)) return null;

  if (/home phone/.test(label)) return null;

  if (/device type|phone type/.test(label)) {
    return {
      field,
      profileKey: "custom",
      value: "Mobile",
      confidence: 0.96,
      bucket: "autofill",
      reason: "phone device type -> Mobile",
    };
  }

  if (/extension/.test(label)) {
    return null;
  }

  if (/country code|phone country/.test(label)) {
    return {
      field,
      profileKey: "custom",
      value: phoneCountryAnswer(profile.personal.country),
      confidence: 0.9,
      bucket: "autofill",
      reason: "phone country code",
    };
  }

  if (/phone number|mobile number|telephone number|primary phone|cell phone|\bcell\b/.test(label) || (/\bphone\b/.test(label) && !/device|extension|country|type|home/.test(label))) {
    const phone = profile.personal.phone;
    if (!phone) return null;
    return {
      field,
      profileKey: "phone",
      value: phone,
      confidence: 0.94,
      bucket: "autofill",
      reason: "phone number field",
    };
  }

  return null;
}

function matchLocationField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  const label = normalize([field.label, field.ariaLabel, field.placeholder, field.name].join(" "));
  // Greenhouse "Location (City)" autocomplete — not street address / work experience location.
  if (!/location|city/.test(label)) return null;
  if (/address|street|work location|job location|company/.test(label) && !/location \(city\)|location city|current location/.test(label)) {
    return null;
  }
  // Bare "City" is handled by canonical city matching.
  if (label === "city" || label === "town") return null;

  const value = formatLocationAnswer(profile);
  if (!value) return null;

  if (
    /location \(city\)|location city|current location|^location$|where are you located|city.*state.*country/.test(label)
    || (/\blocation\b/.test(label) && field.isCustomDropdown)
    || (/\blocation\b/.test(label) && /city/.test(label))
  ) {
    return {
      field,
      profileKey: "city",
      value,
      confidence: 0.94,
      bucket: "autofill",
      reason: "location autocomplete",
    };
  }
  return null;
}

function matchSignatureField(field: DetectedField, profile: UserProfile, signals: string): MatchedField | null {
  const label = normalize([field.label, field.ariaLabel, field.placeholder, field.name].join(" "));
  if (!/applicant signature|^signature$/.test(label) || /date/.test(label)) return null;
  const value = `${profile.personal.firstName} ${profile.personal.lastName}`.trim();
  if (!value) return null;
  return {
    field,
    profileKey: "custom",
    value,
    confidence: 0.9,
    bucket: "autofill",
    reason: "applicant signature",
  };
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

  // Keep section out of general matching — "Address" section otherwise beats "City"
  // and fills the street into the city field.
  const signals = [
    field.label,
    field.ariaLabel,
    field.placeholder,
    field.name,
  ].filter(Boolean).join(" ");
  const signalsWithSection = [signals, field.section].filter(Boolean).join(" ");

  const workHistoryMatch = matchWorkExperienceField(field, profile, signalsWithSection);
  if (workHistoryMatch) return workHistoryMatch;

  const educationMatch = matchEducationField(field, profile, signalsWithSection);
  if (educationMatch) return educationMatch;

  const dateMatch = matchDateField(field, profile, signalsWithSection);
  if (dateMatch) return dateMatch;

  const phoneMatch = matchPhoneField(field, profile, signals);
  if (phoneMatch) return phoneMatch;

  const locationMatch = matchLocationField(field, profile, signals);
  if (locationMatch) return locationMatch;

  const signatureMatch = matchSignatureField(field, profile, signals);
  if (signatureMatch) return signatureMatch;

  const ghKey = field.name ? resolveGreenhouseName(field.name) : undefined;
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
    return {
      field,
      profileKey: ghKey,
      value: "",
      confidence: 0.9,
      bucket: "review",
      reason: `profile empty for ${ghKey}`,
    };
  }

  const isChoiceControl =
    field.isSelect || field.isCustomDropdown || field.inputType === "radio" || field.inputType === "checkbox";
  // Long Workday/Greenhouse application questions must not fuzzy-match short keys like
  // "employer" / "phone" / "source". Infer Yes/No (etc.) before the canonical loop.
  const questionLike =
    signals.length >= 40
    || /\?/.test(field.label)
    || /select one|please select|choose one/.test(normalize(field.label));
  if (isChoiceControl && questionLike) {
    const custom = Object.entries(profile.customAnswers).find(([question]) => fuzzyScore(signals, question) >= 0.75);
    if (custom?.[1]) {
      return {
        field,
        profileKey: "custom",
        value: custom[1],
        confidence: 0.88,
        bucket: "autofill",
        reason: `matched custom answer "${custom[0].slice(0, 40)}"`,
      };
    }
    const inferredEarly = inferDropdownAnswer(signals.length >= 20 ? signals : field.label, profile);
    // When the visible label is only "Select One", Workday puts the real question in aria/section/name nearby —
    // also try the full signals blob from detector enhance (row label).
    const inferred = inferredEarly || inferDropdownAnswer([field.label, field.ariaLabel, field.section, field.name].join(" "), profile);
    if (inferred) {
      return {
        field,
        profileKey: "custom",
        value: inferred,
        confidence: 0.86,
        bucket: "autofill",
        reason: "inferred application-question answer",
      };
    }
    if (/^(select one|select|choose one|please select)$/i.test(field.label.trim())) {
      return null;
    }
  }

  let bestKey: FieldKey | null = null;
  let bestScore = 0;
  let bestLabelLen = 0;
  let bestReason = "";

  for (const def of CANONICAL_FIELDS) {
    if (def.sensitive && !profile.eeo.enabled) continue;
    if (def.key === "phone") {
      const lab = normalize(signals);
      if (/extension|device type|country code|area code/.test(lab)) continue;
    }

    let score = 0;
    let matchedLabelLen = 0;
    for (const label of def.labels) {
      const s = fuzzyScore(signals, label);
      if (s > score || (s === score && label.length > matchedLabelLen)) {
        score = s;
        matchedLabelLen = label.length;
      }
    }
    if (def.autocomplete?.length && field.autocomplete) {
      if (def.autocomplete.includes(field.autocomplete)) score = Math.max(score, 0.95);
    }
    if (def.inputTypes?.includes(field.inputType)) score = Math.max(score, 0.6);

    // Prefer longer label hits when scores tie (avoids short aliases stealing fields).
    if (score > bestScore || (score === bestScore && matchedLabelLen > bestLabelLen)) {
      bestScore = score;
      bestLabelLen = matchedLabelLen;
      bestKey = def.key;
      bestReason = `matched label "${signals.slice(0, 40)}" -> ${def.key}`;
    }
  }

  if (!bestKey || bestScore < CONFIDENCE_REVIEW) {
    if (field.isSelect || field.isCustomDropdown || field.inputType === "radio" || field.inputType === "checkbox") {
      const custom = Object.entries(profile.customAnswers).find(([question]) => fuzzyScore(signals, question) >= 0.75);
      if (custom?.[1]) {
        return {
          field,
          profileKey: "custom",
          value: custom[1],
          confidence: 0.76,
          bucket: "autofill",
          reason: `matched custom answer "${custom[0].slice(0, 40)}"`,
        };
      }
      const inferred = inferDropdownAnswer(signals, profile);
      if (inferred) {
        return {
          field,
          profileKey: "custom",
          value: inferred,
          confidence: 0.74,
          bucket: "autofill",
          reason: "inferred yes/no answer from legal dropdown question",
        };
      }
    }
    return null;
  }

  const value = profileValue(profile, bestKey);
  if (!value && bestKey !== "resumeFile") {
    return {
      field,
      profileKey: bestKey,
      value: "",
      confidence: bestScore,
      bucket: "review",
      reason: `profile empty for ${bestKey}`,
    };
  }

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

export function buildMatches(
  fields: DetectedField[],
  profile: UserProfile,
  learnedPatterns: LearnedPattern[] = [],
): {
  matched: MatchedField[];
  unmatched: DetectedField[];
  review: MatchedField[];
} {
  const matched: MatchedField[] = [];
  const review: MatchedField[] = [];
  const matchedIds = new Set<string>();

  for (const field of fields) {
    const learned = matchLearnedPattern(field, learnedPatterns);
    if (learned) {
      matchedIds.add(field.id);
      matched.push(learned);
      continue;
    }

    const m = matchField(field, profile);
    if (!m) continue;
    matchedIds.add(field.id);
    if (m.bucket === "autofill") matched.push(m);
    else if (m.bucket === "review") review.push(m);
  }

  const unmatched = fields.filter((f) => !matchedIds.has(f.id));
  return { matched, unmatched, review };
}
