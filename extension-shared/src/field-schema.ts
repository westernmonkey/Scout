/** Canonical profile field taxonomy for ATS autofill matching. */

export const PROFILE_SCHEMA_VERSION = 1;

export type FieldKey =
  | "firstName"
  | "lastName"
  | "preferredName"
  | "email"
  | "phone"
  | "addressLine1"
  | "addressLine2"
  | "city"
  | "state"
  | "zip"
  | "country"
  | "linkedin"
  | "portfolio"
  | "website"
  | "workAuthorization"
  | "requiresSponsorship"
  | "raceEthnicity"
  | "gender"
  | "veteranStatus"
  | "disabilityStatus"
  | "salaryExpectation"
  | "startDate"
  | "willingToRelocate"
  | "howDidYouHear"
  | "pronouns"
  | "currentCompany"
  | "yearsOfExperience"
  | "coverLetter"
  | "resumeFile"
  | "skills"
  | "education"
  | "workHistory"
  | "references"
  | "customAnswers";

export interface CanonicalFieldDef {
  key: FieldKey;
  labels: string[];
  autocomplete?: string[];
  inputTypes?: string[];
  sensitive?: boolean;
}

export const CANONICAL_FIELDS: CanonicalFieldDef[] = [
  { key: "firstName", labels: ["first name", "given name", "legal first name"], autocomplete: ["given-name"] },
  { key: "lastName", labels: ["last name", "family name", "surname", "legal last name"], autocomplete: ["family-name"] },
  { key: "preferredName", labels: ["preferred name", "nickname", "name you go by"] },
  { key: "email", labels: ["email", "e-mail", "email address"], autocomplete: ["email"], inputTypes: ["email"] },
  { key: "phone", labels: ["phone", "mobile", "telephone", "cell", "cell phone"], autocomplete: ["tel"], inputTypes: ["tel"] },
  { key: "addressLine1", labels: ["address", "street address", "address line 1"], autocomplete: ["address-line1"] },
  { key: "addressLine2", labels: ["address line 2", "apt", "suite", "unit", "apartment", "apt/suite", "unit number"], autocomplete: ["address-line2"] },
  { key: "city", labels: ["city", "town", "location city", "location (city)", "working from", "work location city"], autocomplete: ["address-level2"] },
  { key: "state", labels: ["state", "province", "region", "county", "state/province", "state or province"], autocomplete: ["address-level1"] },
  { key: "zip", labels: ["zip", "zip code", "postal code", "postcode", "postal", "zip/postal code", "zip/postal"], autocomplete: ["postal-code"] },
  { key: "country", labels: ["country", "phone country", "country code"], autocomplete: ["country", "country-name"] },
  { key: "linkedin", labels: ["linkedin", "linkedin url", "linkedin profile"] },
  { key: "portfolio", labels: ["portfolio", "personal website", "website url"] },
  { key: "website", labels: ["website", "url", "github", "github url"] },
  {
    key: "workAuthorization",
    labels: [
      "work authorization",
      "legally authorized",
      "legally authorized to work",
      "authorized to work",
      "authorized to work in the united states",
      "right to work",
      "work permit",
    ],
  },
  { key: "requiresSponsorship", labels: ["sponsorship", "visa sponsorship", "require sponsorship", "need sponsorship", "employment visa sponsorship"] },
  { key: "raceEthnicity", labels: ["race", "ethnicity", "ethnic background"], sensitive: true },
  { key: "gender", labels: ["gender", "sex"], sensitive: true },
  { key: "veteranStatus", labels: ["veteran", "military service"], sensitive: true },
  { key: "disabilityStatus", labels: ["disability", "disabled"], sensitive: true },
  { key: "salaryExpectation", labels: ["salary", "compensation", "pay expectation", "expected salary", "desired salary", "desired compensation"] },
  { key: "startDate", labels: ["start date", "available", "availability", "when can you start", "available start date"] },
  { key: "willingToRelocate", labels: ["relocate", "willing to relocate", "relocation"] },
  { key: "howDidYouHear", labels: ["how did you hear", "referral source", "where did you hear", "how did you find", "source of application"] },
  { key: "pronouns", labels: ["pronouns", "preferred pronouns"] },
  { key: "currentCompany", labels: ["current company", "current employer"] },
  { key: "yearsOfExperience", labels: ["years of experience", "experience years", "total experience"] },
  { key: "coverLetter", labels: ["cover letter", "motivation", "why do you want"] },
  { key: "resumeFile", labels: ["resume", "cv", "upload resume", "attach resume"], inputTypes: ["file"] },
  { key: "skills", labels: ["skills", "technical skills", "competencies"] },
];

export interface WorkHistoryEntry {
  id: string;
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  description: string;
  current: boolean;
}

export interface EducationEntry {
  id: string;
  school: string;
  degree: string;
  major: string;
  gpa: string;
  startDate: string;
  endDate: string;
}

export interface PersonalInfo {
  firstName: string;
  lastName: string;
  preferredName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  linkedin: string;
  portfolio: string;
  website: string;
  dateOfBirth: string;
  ageRange: string;
}

export interface WorkAuthorization {
  authorized: string;
  requiresSponsorship: string;
  willingToRelocate: string;
  startDate: string;
  salaryExpectation: string;
  howDidYouHear: string;
}

export interface EeoInfo {
  enabled: boolean;
  raceEthnicity: string;
  gender: string;
  veteranStatus: string;
  disabilityStatus: string;
  pronouns: string;
}

export interface ResumeMeta {
  fileName: string;
  parsedText: string;
  parsedAt: string | null;
}

export interface UserProfile {
  schemaVersion: number;
  personal: PersonalInfo;
  workAuthorization: WorkAuthorization;
  eeo: EeoInfo;
  workHistory: WorkHistoryEntry[];
  education: EducationEntry[];
  skills: string[];
  customAnswers: Record<string, string>;
  resume: ResumeMeta;
  updatedAt: string;
}

export function emptyProfile(): UserProfile {
  const now = new Date().toISOString();
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    personal: {
      firstName: "", lastName: "", preferredName: "", email: "", phone: "",
      addressLine1: "", addressLine2: "", city: "", state: "", zip: "", country: "United States",
      linkedin: "", portfolio: "", website: "",
      dateOfBirth: "", ageRange: "",
    },
    workAuthorization: {
      authorized: "Yes", requiresSponsorship: "No", willingToRelocate: "Yes",
      startDate: "", salaryExpectation: "", howDidYouHear: "Company website",
    },
    eeo: {
      enabled: false, raceEthnicity: "Decline to self-identify", gender: "Decline to self-identify",
      veteranStatus: "I am not a protected veteran", disabilityStatus: "I do not wish to answer",
      pronouns: "",
    },
    workHistory: [],
    education: [],
    skills: [],
    customAnswers: {},
    resume: { fileName: "", parsedText: "", parsedAt: null },
    updatedAt: now,
  };
}

export function migrateProfile(raw: Partial<UserProfile>): UserProfile {
  const base = emptyProfile();
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    schemaVersion: PROFILE_SCHEMA_VERSION,
    personal: { ...base.personal, ...(raw.personal ?? {}) },
    workAuthorization: { ...base.workAuthorization, ...(raw.workAuthorization ?? {}) },
    eeo: { ...base.eeo, ...(raw.eeo ?? {}) },
    workHistory: raw.workHistory ?? [],
    education: raw.education ?? [],
    skills: raw.skills ?? [],
    customAnswers: raw.customAnswers ?? {},
    resume: { ...base.resume, ...(raw.resume ?? {}) },
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}
