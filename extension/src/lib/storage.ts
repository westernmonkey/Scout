import { emptyProfile, migrateProfile, type UserProfile } from "@shared/field-schema";
import type { ApplicationLogEntry, TelemetryEntry } from "@shared/messages";
import type { QueueItem, QueueItemStatus, QueueState } from "@shared/types";
import { dedupeQueueItems, normalizeUrl, queueCounts } from "@shared/queue";
import { pruneExcludedQueueItems } from "../background/healthcare-filter";

const PROFILE_KEY = "userProfile";
const APP_LOG_KEY = "applicationLog";
const TELEMETRY_KEY = "telemetry";
const QUEUE_KEY = "internshipQueue";
const MANUAL_URLS_KEY = "manualJobrightUrls";
const LEARNED_PATTERNS_KEY = "learnedFillPatterns";
const RESUME_FILE_KEY = "storedResumeFile";
const MAX_RESUME_FILE_BYTES = 8 * 1024 * 1024;

export interface StoredResumeFile {
  fileName: string;
  mimeType: string;
  base64: string;
  size: number;
  lastModified: number;
  savedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export async function saveResumeFile(file: File): Promise<StoredResumeFile> {
  if (file.size > MAX_RESUME_FILE_BYTES) {
    throw new Error("Resume must be 8 MB or smaller.");
  }
  const stored: StoredResumeFile = {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    base64: bytesToBase64(new Uint8Array(await file.arrayBuffer())),
    size: file.size,
    lastModified: file.lastModified,
    savedAt: new Date().toISOString(),
  };
  await chrome.storage.local.set({ [RESUME_FILE_KEY]: stored });
  return stored;
}

export async function getResumeFile(): Promise<StoredResumeFile | null> {
  const data = await chrome.storage.local.get(RESUME_FILE_KEY);
  const stored = data[RESUME_FILE_KEY] as Partial<StoredResumeFile> | undefined;
  if (!stored?.fileName || !stored.base64) return null;
  return stored as StoredResumeFile;
}

export async function clearResumeFile(): Promise<void> {
  await chrome.storage.local.remove(RESUME_FILE_KEY);
}

export interface LearnedPattern {
  questionPattern: string;
  answerValue: string;
  fieldType: "text" | "select" | "checkbox" | "radio";
  confidence: number;
  source: "vision-learned" | "manual";
  learnedAt: string;
}

export async function getLearnedPatterns(): Promise<LearnedPattern[]> {
  const data = await chrome.storage.local.get(LEARNED_PATTERNS_KEY);
  return (data[LEARNED_PATTERNS_KEY] as LearnedPattern[]) ?? [];
}

export async function addLearnedPatterns(patterns: LearnedPattern[]): Promise<LearnedPattern[]> {
  const existing = await getLearnedPatterns();
  const merged = [...existing];
  for (const p of patterns) {
    const idx = merged.findIndex((e) => e.questionPattern === p.questionPattern);
    if (idx >= 0) {
      merged[idx] = p;
    } else {
      merged.push(p);
    }
  }
  await chrome.storage.local.set({ [LEARNED_PATTERNS_KEY]: merged.slice(-200) });
  return merged;
}

export async function clearLearnedPatterns(): Promise<void> {
  await chrome.storage.local.remove(LEARNED_PATTERNS_KEY);
}

const PROFILE_SEED = {
  personal: {
    firstName: "Stavan",
    lastName: "Sagala",
    email: "ssagala@wisc.edu",
    phone: "608-421-4672",
    addressLine1: "835 W Dayton St",
    addressLine2: "",
    city: "Madison",
    state: "WI",
    zip: "53706",
    country: "United States",
    dateOfBirth: "2007-01-01",
    ageRange: "18-20",
  },
  workAuthorization: {
    authorized: "Yes",
    requiresSponsorship: "No",
    howDidYouHear: "Company website",
  },
  eeo: {
    enabled: true,
    raceEthnicity: "Asian",
    veteranStatus: "I am not a protected veteran",
    disabilityStatus: "No, I do not have a disability",
    gender: "Man",
    pronouns: "",
  },
  education: [
    {
      id: "edu-uwmadison-bs-cs-stats",
      school: "University of Wisconsin-Madison",
      degree: "Bachelor of Science",
      major: "Computer Science and Statistics",
      gpa: "",
      startDate: "2025-09",
      endDate: "2028-05",
    },
  ],
  workHistory: [
    {
      id: "work-linkit-product-lead",
      company: "Linkit - Fintech Company",
      title: "Product Lead",
      location: "Dubai",
      startDate: "2026-05",
      endDate: "2026-06",
      description: "Built bank statement analysis workflows and lead-capture automation for UAE SME clients.",
      current: false,
    },
    {
      id: "work-ragsdale-undergrad-researcher",
      company: "Ragsdale Lab",
      title: "Undergraduate Researcher",
      location: "Madison",
      startDate: "2026-01",
      endDate: "2026-05",
      description: "Developed synthetic-data and transformer workflows for phylogenetic ML analysis.",
      current: false,
    },
  ],
  skills: [
    "Java",
    "Python",
    "JavaScript",
    "HTML/CSS",
    "R",
    "React",
    "Node.js",
    "Flask",
    "DuckDB",
    "Git",
    "Google Cloud Platform",
    "Pandas",
    "NumPy",
    "Scikit-Learn",
    "OpenCV",
    "PyTorch",
  ],
} as const;

function fillIfBlank(current: string, fallback: string): string {
  return current.trim() ? current : fallback;
}

function shouldReplaceEeoValue(current: string): boolean {
  const value = current.trim().toLowerCase();
  return (
    !value
    || value === "decline to self-identify"
    || value === "i do not wish to answer"
    || value === "prefer not to say"
  );
}

function applySeedIfMissing(profile: UserProfile): UserProfile {
  const next: UserProfile = {
    ...profile,
    personal: { ...profile.personal },
    workAuthorization: { ...profile.workAuthorization },
    eeo: { ...profile.eeo },
    education: [...profile.education],
    workHistory: [...profile.workHistory],
    skills: [...profile.skills],
  };

  next.personal.firstName = fillIfBlank(next.personal.firstName, PROFILE_SEED.personal.firstName);
  next.personal.lastName = fillIfBlank(next.personal.lastName, PROFILE_SEED.personal.lastName);
  next.personal.email = fillIfBlank(next.personal.email, PROFILE_SEED.personal.email);
  next.personal.phone = fillIfBlank(next.personal.phone, PROFILE_SEED.personal.phone);
  next.personal.addressLine1 = fillIfBlank(next.personal.addressLine1, PROFILE_SEED.personal.addressLine1);
  next.personal.addressLine2 = fillIfBlank(next.personal.addressLine2, PROFILE_SEED.personal.addressLine2);
  next.personal.city = fillIfBlank(next.personal.city, PROFILE_SEED.personal.city);
  next.personal.state = fillIfBlank(next.personal.state, PROFILE_SEED.personal.state);
  next.personal.zip = fillIfBlank(next.personal.zip, PROFILE_SEED.personal.zip);
  next.personal.country = fillIfBlank(next.personal.country, PROFILE_SEED.personal.country);
  next.personal.dateOfBirth = fillIfBlank(next.personal.dateOfBirth, PROFILE_SEED.personal.dateOfBirth);
  next.personal.ageRange = fillIfBlank(next.personal.ageRange, PROFILE_SEED.personal.ageRange);
  next.workAuthorization.authorized = fillIfBlank(next.workAuthorization.authorized, PROFILE_SEED.workAuthorization.authorized);
  next.workAuthorization.requiresSponsorship = fillIfBlank(
    next.workAuthorization.requiresSponsorship,
    PROFILE_SEED.workAuthorization.requiresSponsorship,
  );
  next.workAuthorization.howDidYouHear = fillIfBlank(
    next.workAuthorization.howDidYouHear,
    PROFILE_SEED.workAuthorization.howDidYouHear,
  );
  next.eeo.enabled = PROFILE_SEED.eeo.enabled;
  if (shouldReplaceEeoValue(next.eeo.raceEthnicity)) next.eeo.raceEthnicity = PROFILE_SEED.eeo.raceEthnicity;
  if (shouldReplaceEeoValue(next.eeo.veteranStatus)) next.eeo.veteranStatus = PROFILE_SEED.eeo.veteranStatus;
  if (shouldReplaceEeoValue(next.eeo.disabilityStatus)) next.eeo.disabilityStatus = PROFILE_SEED.eeo.disabilityStatus;
  next.eeo.gender = fillIfBlank(next.eeo.gender, PROFILE_SEED.eeo.gender);
  next.eeo.pronouns = fillIfBlank(next.eeo.pronouns, PROFILE_SEED.eeo.pronouns);

  if (next.education.length === 0) next.education = [...PROFILE_SEED.education];
  if (next.workHistory.length === 0) next.workHistory = [...PROFILE_SEED.workHistory];
  if (next.skills.length === 0) next.skills = [...PROFILE_SEED.skills];

  return next;
}

export function emptyQueue(): QueueState {
  return { items: [], activeItemId: null, builtAt: null };
}

export async function getProfile(): Promise<UserProfile> {
  const data = await chrome.storage.local.get(PROFILE_KEY);
  const base = migrateProfile(data[PROFILE_KEY]);
  const seeded = applySeedIfMissing(base);
  if (JSON.stringify(seeded) !== JSON.stringify(base)) {
    await saveProfile(seeded);
  }
  return seeded;
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  const next = { ...profile, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [PROFILE_KEY]: next });
}

export async function resetProfile(): Promise<UserProfile> {
  const profile = emptyProfile();
  await clearResumeFile();
  await saveProfile(profile);
  return profile;
}

export async function exportProfileJson(): Promise<string> {
  const profile = await getProfile();
  return JSON.stringify(profile, null, 2);
}

export async function importProfileJson(json: string): Promise<UserProfile> {
  const parsed = migrateProfile(JSON.parse(json));
  await saveProfile(parsed);
  return parsed;
}

export async function logApplication(entry: Omit<ApplicationLogEntry, "id" | "createdAt">): Promise<void> {
  const data = await chrome.storage.local.get(APP_LOG_KEY);
  const entries = (data[APP_LOG_KEY] as ApplicationLogEntry[]) ?? [];
  entries.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  await chrome.storage.local.set({ [APP_LOG_KEY]: entries.slice(0, 200) });
}

export async function getApplicationLog(): Promise<ApplicationLogEntry[]> {
  const data = await chrome.storage.local.get(APP_LOG_KEY);
  return (data[APP_LOG_KEY] as ApplicationLogEntry[]) ?? [];
}

export async function logTelemetry(ats: string, event: string, detail: string): Promise<void> {
  const data = await chrome.storage.local.get(TELEMETRY_KEY);
  const entries = (data[TELEMETRY_KEY] as TelemetryEntry[]) ?? [];
  entries.unshift({ ts: new Date().toISOString(), ats, event, detail });
  await chrome.storage.local.set({ [TELEMETRY_KEY]: entries.slice(0, 500) });
}

export async function getTelemetry(): Promise<TelemetryEntry[]> {
  const data = await chrome.storage.local.get(TELEMETRY_KEY);
  return (data[TELEMETRY_KEY] as TelemetryEntry[]) ?? [];
}

export async function getQueue(): Promise<QueueState> {
  const data = await chrome.storage.local.get(QUEUE_KEY);
  const queue = (data[QUEUE_KEY] as QueueState) ?? emptyQueue();
  const deduped = dedupeQueueItems(queue.items);
  const items = pruneExcludedQueueItems(deduped);
  if (items.length !== queue.items.length) {
    const cleaned = { ...queue, items };
    await saveQueue(cleaned);
    return cleaned;
  }
  return queue;
}

export async function saveQueue(queue: QueueState): Promise<void> {
  await chrome.storage.local.set({ [QUEUE_KEY]: queue });
}

export async function getManualUrls(): Promise<string[]> {
  const data = await chrome.storage.local.get(MANUAL_URLS_KEY);
  return (data[MANUAL_URLS_KEY] as string[]) ?? [];
}

export async function saveManualUrls(urls: string[]): Promise<void> {
  await chrome.storage.local.set({ [MANUAL_URLS_KEY]: urls });
}

export async function updateQueueItem(
  itemId: string,
  patch: Partial<QueueItem>,
): Promise<QueueState> {
  const queue = await getQueue();
  queue.items = queue.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i));
  if (patch.status === "opened") queue.activeItemId = itemId;
  await saveQueue(queue);
  return queue;
}

export async function setQueueItems(items: QueueItem[], builtAt: string | null = new Date().toISOString()): Promise<QueueState> {
  const queue: QueueState = { items, activeItemId: null, builtAt };
  await saveQueue(queue);
  return queue;
}

export function getQueueCounts(queue: QueueState) {
  return queueCounts(queue.items);
}

export async function findQueueItemByUrl(url: string): Promise<QueueItem | null> {
  const queue = await getQueue();
  const norm = normalizeUrl(url);
  return queue.items.find((i) => normalizeUrl(i.url) === norm) ?? null;
}

export async function syncQueueFromFill(
  jobUrl: string,
  result: { filled: number; failed: number; review: number },
): Promise<void> {
  const item = await findQueueItemByUrl(jobUrl);
  if (!item) return;
  let status: QueueItemStatus = "opened";
  if (result.filled > 0 && result.failed === 0) status = "filled";
  else if (result.failed > 0 && result.filled === 0) status = "failed";
  await updateQueueItem(item.id, { status });
}
