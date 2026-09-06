/** Canonical ATS education picker values + school name normalization. */

export const DEGREES = [
  "High School Diploma",
  "Associate's Degree",
  "Bachelor's Degree",
  "Master's Degree",
  "MBA",
  "JD",
  "MD",
  "Doctorate",
] as const;

export const DISCIPLINES = [
  "Accounting",
  "Aerospace Engineering",
  "Anthropology",
  "Architecture",
  "Art History",
  "Biochemistry",
  "Biology",
  "Biomedical Engineering",
  "Business Administration",
  "Chemical Engineering",
  "Chemistry",
  "Civil Engineering",
  "Communications",
  "Computer Engineering",
  "Computer Science",
  "Data Science",
  "Economics",
  "Education",
  "Electrical Engineering",
  "English",
  "Environmental Science",
  "Finance",
  "Fine Arts",
  "Genetics",
  "Geography",
  "History",
  "Human Resources",
  "Industrial Engineering",
  "Information Systems",
  "Information Technology",
  "International Relations",
  "Journalism",
  "Law",
  "Linguistics",
  "Management",
  "Marketing",
  "Materials Science",
  "Mathematics",
  "Mechanical Engineering",
  "Medicine",
  "Music",
  "Neuroscience",
  "Nursing",
  "Operations Research",
  "Philosophy",
  "Physics",
  "Political Science",
  "Psychology",
  "Public Health",
  "Public Policy",
  "Robotics",
  "Sociology",
  "Software Engineering",
  "Statistics",
  "Supply Chain Management",
  "Systems Engineering",
  "Theater",
  "Other",
] as const;

export const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const;

export function gpaOptions(): string[] {
  const out: string[] = [];
  for (let n = 400; n >= 200; n--) {
    out.push((n / 100).toFixed(2));
  }
  return out;
}

export function yearOptions(from = 1990, to = new Date().getFullYear() + 6): string[] {
  const out: string[] = [];
  for (let y = to; y >= from; y--) out.push(String(y));
  return out;
}

/** Collapse punctuation so ATS school spellings match. */
export function normalizeSchool(name: string): string {
  return name
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/\bat\b/g, " ")
    .replace(/[,–—_/]+/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Display variants ATS school dropdowns commonly use. */
export function schoolVariants(name: string): string[] {
  const raw = name.trim();
  if (!raw) return [];
  const out = new Set<string>([raw]);

  const spacedHyphen = raw.replace(/\s*-\s*/g, " - ");
  const tightHyphen = raw.replace(/\s*-\s*/g, "-");
  const comma = raw.replace(/\s*-\s*/g, ", ");
  out.add(spacedHyphen);
  out.add(tightHyphen);
  out.add(comma);

  const uw = raw.match(/^University of ([A-Za-z]+)\s*[-–,]\s*([A-Za-z]+)$/i);
  if (uw) {
    const state = uw[1]!;
    const city = uw[2]!;
    out.add(`University of ${state}-${city}`);
    out.add(`University of ${state} - ${city}`);
    out.add(`University of ${state}, ${city}`);
    out.add(`UW-${city}`);
    out.add(`UW - ${city}`);
  }

  return [...out];
}

export function matchDegreeOption(parsed: string): string {
  const n = parsed.toLowerCase();
  if (!n) return "";
  if (/ph\.?\s?d|doctor/.test(n)) return "Doctorate";
  if (/mba/.test(n)) return "MBA";
  if (/\bjd\b|juris/.test(n)) return "JD";
  if (/\bmd\b|medicine/.test(n)) return "MD";
  if (/master/.test(n)) return "Master's Degree";
  if (/bachelor|b\.?\s?s|b\.?\s?a/.test(n)) return "Bachelor's Degree";
  if (/associate/.test(n)) return "Associate's Degree";
  if (/high school|diploma/.test(n)) return "High School Diploma";
  return DEGREES.find((d) => d.toLowerCase() === n) ?? "";
}

export function matchDisciplineOption(parsed: string): string {
  const n = parsed.trim().toLowerCase();
  if (!n) return "";
  const exact = DISCIPLINES.find((d) => d.toLowerCase() === n);
  if (exact) return exact;
  const partial = DISCIPLINES.find(
    (d) => n.includes(d.toLowerCase()) || d.toLowerCase().includes(n),
  );
  return partial ?? "";
}

export function splitIsoMonth(iso: string): { year: string; month: string } {
  const m = iso.match(/^(\d{4})-(\d{2})$/);
  if (m) return { year: m[1]!, month: m[2]! };
  if (/^\d{4}$/.test(iso)) return { year: iso, month: "" };
  return { year: "", month: "" };
}

export function joinIsoMonth(year: string, month: string): string {
  if (!year) return "";
  if (!month) return year;
  return `${year}-${month}`;
}
