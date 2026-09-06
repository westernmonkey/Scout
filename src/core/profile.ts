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
  { key: "addressLine2", labels: ["address line 2", "apt", "suite", "unit", "apartment"], autocomplete: ["address-line2"] },
  { key: "city", labels: ["city", "town", "location city"], autocomplete: ["address-level2"] },
  { key: "state", labels: ["state", "province", "region", "state/province"], autocomplete: ["address-level1"] },
  { key: "zip", labels: ["zip", "zip code", "postal code", "postcode"], autocomplete: ["postal-code"] },
  { key: "country", labels: ["country", "phone country", "country code"], autocomplete: ["country", "country-name"] },
  { key: "linkedin", labels: ["linkedin", "linkedin url", "linkedin profile"] },
  { key: "portfolio", labels: ["portfolio", "personal website", "website url"] },
  { key: "website", labels: ["website", "url", "github", "github url"] },
  {
    key: "workAuthorization",
    labels: [
      "work authorization",
      "legally authorized",
      "authorized to work",
      "right to work",
      "work permit",
    ],
  },
  { key: "requiresSponsorship", labels: ["sponsorship", "visa sponsorship", "require sponsorship", "need sponsorship"] },
  { key: "raceEthnicity", labels: ["race", "ethnicity", "ethnic background"], sensitive: true },
  { key: "gender", labels: ["gender", "sex"], sensitive: true },
  { key: "veteranStatus", labels: ["veteran", "military service"], sensitive: true },
  { key: "disabilityStatus", labels: ["disability", "disabled"], sensitive: true },
  { key: "salaryExpectation", labels: ["salary", "compensation", "expected salary", "desired salary"] },
  { key: "startDate", labels: ["start date", "available", "availability", "when can you start"] },
  { key: "willingToRelocate", labels: ["relocate", "willing to relocate", "relocation"] },
  { key: "howDidYouHear", labels: ["how did you hear", "referral source", "where did you hear", "how did you find"] },
  { key: "pronouns", labels: ["pronouns", "preferred pronouns"] },
  { key: "currentCompany", labels: ["current company", "current employer"] },
  { key: "yearsOfExperience", labels: ["years of experience", "experience years"] },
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

export interface UserProfile {
  schemaVersion: number;
  personal: {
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
  };
  workAuthorization: {
    authorized: string;
    requiresSponsorship: string;
    willingToRelocate: string;
    startDate: string;
    salaryExpectation: string;
    howDidYouHear: string;
  };
  eeo: {
    enabled: boolean;
    raceEthnicity: string;
    gender: string;
    veteranStatus: string;
    disabilityStatus: string;
    pronouns: string;
  };
  workHistory: WorkHistoryEntry[];
  education: EducationEntry[];
  skills: string[];
  customAnswers: Record<string, string>;
  resume: {
    fileName: string;
    parsedText: string;
    parsedAt: string | null;
  };
  updatedAt: string;
}

export function emptyProfile(): UserProfile {
  return {
    schemaVersion: 1,
    personal: {
      firstName: "",
      lastName: "",
      preferredName: "",
      email: "",
      phone: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      zip: "",
      country: "",
      linkedin: "",
      portfolio: "",
      website: "",
      dateOfBirth: "",
      ageRange: "",
    },
    workAuthorization: {
      authorized: "",
      requiresSponsorship: "",
      willingToRelocate: "",
      startDate: "",
      salaryExpectation: "",
      howDidYouHear: "",
    },
    eeo: {
      enabled: false,
      raceEthnicity: "",
      gender: "",
      veteranStatus: "",
      disabilityStatus: "",
      pronouns: "",
    },
    workHistory: [],
    education: [],
    skills: [],
    customAnswers: {},
    resume: { fileName: "", parsedText: "", parsedAt: null },
    updatedAt: new Date().toISOString(),
  };
}

export function migrateProfile(raw: Partial<UserProfile>): UserProfile {
  const base = emptyProfile();
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    schemaVersion: 1,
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
