export interface ParsedResume {
  text: string;
  skills: string[];
  education: Array<{ school: string; degree: string; major: string; startDate: string; endDate: string }>;
  workHistory: Array<{ company: string; title: string; startDate: string; endDate: string; description: string }>;
}

export async function parseResumeBuffer(buf: Buffer, fileName: string): Promise<ParsedResume> {
  let text = "";
  if (fileName.toLowerCase().endsWith(".pdf")) {
    try {
      const pdf = await import("pdf-parse");
      const parsed = await pdf.default(buf);
      text = parsed.text || "";
    } catch {
      text = buf.toString("utf8");
    }
  } else {
    text = buf.toString("utf8");
  }

  return {
    text: text.trim(),
    skills: extractSkills(text),
    education: extractEducation(text),
    workHistory: extractWorkHistory(text),
  };
}

const SECTION_HEADERS = [
  "education",
  "experience",
  "work experience",
  "employment",
  "projects",
  "skills",
  "technical skills",
  "certifications",
  "awards",
  "activities",
  "leadership",
  "publications",
  "summary",
  "objective",
];

function isSectionHeader(line: string): string | null {
  const norm = line.trim().toLowerCase().replace(/[:•\-\s]+$/, "");
  if (norm.length > 24) return null;
  for (const header of SECTION_HEADERS) {
    if (norm === header) return header;
  }
  return null;
}

/** Insert spaces where PDF extraction glues words together (e.g. "CertificateSep" -> "Certificate Sep"). */
function deglue(line: string): string {
  return line
    .replace(/([a-z,])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d{4}\b)/g, "$1 $2")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Split resume text into named sections keyed by their lowercased header. */
function splitSections(text: string): Record<string, string[]> {
  const lines = text.split("\n").map((l) => l.trim());
  const sections: Record<string, string[]> = {};
  let current = "header";
  sections[current] = [];
  for (const line of lines) {
    if (!line) continue;
    const header = isSectionHeader(line);
    if (header) {
      current = header;
      if (!sections[current]) sections[current] = [];
      continue;
    }
    (sections[current] ??= []).push(deglue(line));
  }
  return sections;
}

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", sept: "09", oct: "10", nov: "11", dec: "12",
};

function toIsoMonth(monthWord: string, year: string): string {
  const key = monthWord.slice(0, 4).toLowerCase().replace(/[^a-z]/g, "");
  const mm = MONTHS[key] ?? MONTHS[key.slice(0, 3)] ?? "";
  return mm ? `${year}-${mm}` : year;
}

/** Extract a [start, end] date pair like "Sep 2025 – May 2028" or "May 2026 – Present". */
function extractDateRange(line: string): { start: string; end: string } | null {
  const re =
    /([A-Za-z]{3,9})\.?\s*(\d{4})\s*[–\-—to]+\s*(present|current|[A-Za-z]{3,9})\.?\s*(\d{4})?/i;
  const m = line.match(re);
  if (!m) return null;
  const start = toIsoMonth(m[1]!, m[2]!);
  const endWord = m[3]!;
  if (/present|current/i.test(endWord)) return { start, end: "" };
  const end = m[4] ? toIsoMonth(endWord, m[4]) : "";
  return { start, end };
}

function normalizeDegree(raw: string): string {
  const s = raw.toLowerCase();
  if (/ph\.?\s?d|doctor/.test(s)) return "Doctorate";
  if (/\bm\.?\s?s\b|master|m\.?\s?eng|m\.?\s?a\b|mba/.test(s)) return "Master's Degree";
  if (/\bb\.?\s?s\b|\bb\.?\s?a\b|bachelor/.test(s)) return "Bachelor's Degree";
  if (/associate/.test(s)) return "Associate's Degree";
  return "";
}

/** Pull the major/field of study out of a degree line ("...in Computer Science, ..."). */
function extractMajor(line: string): string {
  const inMatch = line.match(/\bin\s+([A-Z][A-Za-z&/ ]+?)(?:,|\.|;|$|\s+[A-Z][a-z]{2,8}\s+\d{4})/);
  if (inMatch?.[1]) {
    return inMatch[1].replace(/\b(and statistics.*)$/i, "and Statistics").trim();
  }
  return "";
}

const SCHOOL_RE = /(university|college|institute of technology|\bschool\b|polytechnic|academy)/i;

/** Strip a trailing "City, ST" location and a duplicated city word off a school line. */
function cleanSchool(line: string): string {
  let s = line.replace(/,?\s*[A-Z]{2}\s*$/, "").trim();
  const words = s.split(/\s+/);
  const last = words[words.length - 1];
  const prev = words[words.length - 2];
  // Drop a trailing duplicated city ("Wisconsin-Madison Madison" -> "Wisconsin-Madison").
  if (words.length >= 2 && last && prev && (last === prev || prev.endsWith(`-${last}`) || prev.endsWith(last))) {
    words.pop();
    s = words.join(" ");
  }
  return s.slice(0, 100).trim();
}

function extractEducation(text: string): ParsedResume["education"] {
  const sections = splitSections(text);
  const lines = sections["education"] ?? [];
  if (!lines.length) return [];

  const entries: ParsedResume["education"] = [];
  let currentSchool = "";
  let pendingDates: { start: string; end: string } | null = null;

  for (const line of lines) {
    const dates = extractDateRange(line);
    const degree = normalizeDegree(line);

    if (SCHOOL_RE.test(line) && !degree) {
      currentSchool = cleanSchool(line);
      if (dates) pendingDates = dates;
      continue;
    }

    if (degree) {
      entries.push({
        school: currentSchool,
        degree,
        major: extractMajor(line),
        startDate: dates?.start ?? pendingDates?.start ?? "",
        endDate: dates?.end ?? pendingDates?.end ?? "",
      });
      pendingDates = null;
      currentSchool = "";
    }
  }

  // If we found a school but no explicit degree line, still record the school.
  if (!entries.length && currentSchool) {
    entries.push({ school: currentSchool, degree: "", major: "", startDate: pendingDates?.start ?? "", endDate: pendingDates?.end ?? "" });
  }

  return entries.slice(0, 5);
}

const TITLE_RE =
  /\b(intern|engineer|developer|analyst|scientist|researcher|manager|lead|consultant|designer|associate|specialist|architect|administrator)\b/i;

function extractWorkHistory(text: string): ParsedResume["workHistory"] {
  const sections = splitSections(text);
  const lines = [...(sections["experience"] ?? []), ...(sections["work experience"] ?? []), ...(sections["employment"] ?? [])];
  if (!lines.length) return [];

  const jobs: ParsedResume["workHistory"] = [];
  let current: ParsedResume["workHistory"][number] | null = null;

  for (const line of lines) {
    const dates = extractDateRange(line);
    const looksLikeTitle = TITLE_RE.test(line) && line.length < 90 && !line.startsWith("•");

    if (looksLikeTitle && dates) {
      // New role: "Product LeadMay 2026 – June 2026"
      if (current) jobs.push(current);
      const title = line
        .replace(/([A-Za-z]{3,9})\.?\s*\d{4}[\s\S]*$/, "")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .trim();
      current = { company: "", title: title.slice(0, 80), startDate: dates.start, endDate: dates.end, description: "" };
      continue;
    }

    if (current && !current.company && !line.startsWith("•") && line.length < 90) {
      // Company/location line following a role header.
      current.company = line.replace(/\s*[-–|].*$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").trim().slice(0, 80);
      continue;
    }

    if (current && line.startsWith("•")) {
      const bullet = line.replace(/^•\s*/, "").trim();
      current.description = current.description ? `${current.description}\n${bullet}` : bullet;
    }
  }
  if (current) jobs.push(current);

  return jobs.filter((j) => j.title).slice(0, 8);
}

function extractSkills(text: string): string[] {
  const sections = splitSections(text);
  const raw = [sections["skills"], sections["technical skills"]].filter(Boolean).flat().join(", ");
  const source = raw || text.match(/skills?:?\s*([\s\S]{0,400})/i)?.[1] || "";
  const stop = /^(languages|frameworks|developer tools|libraries|tools|technologies)$/i;
  return [...new Set(
    source
      .split(/[,•\n|]/)
      .map((s) => s.replace(/^[a-z ]+:/i, "").trim())
      .filter((s) => s.length > 1 && s.length < 30 && !stop.test(s)),
  )].slice(0, 30);
}
