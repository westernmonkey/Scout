import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const CACHE_FILE = path.join(DATA_DIR, "answer-cache.json");

export interface CacheEntry {
  questionHash: string;
  company: string;
  question: string;
  answer: string;
  createdAt: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function questionHash(question: string, company: string): string {
  return crypto.createHash("sha256").update(`${company}::${question.trim().toLowerCase()}`).digest("hex").slice(0, 16);
}

export function loadCache(): CacheEntry[] {
  ensureDataDir();
  if (!fs.existsSync(CACHE_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as CacheEntry[];
  } catch {
    return [];
  }
}

export function saveCache(entries: CacheEntry[]): void {
  ensureDataDir();
  fs.writeFileSync(CACHE_FILE, JSON.stringify(entries.slice(-500), null, 2));
}

export function getCachedAnswer(question: string, company: string): CacheEntry | null {
  const hash = questionHash(question, company);
  return loadCache().find((e) => e.questionHash === hash) ?? null;
}

export function setCachedAnswer(question: string, company: string, answer: string): CacheEntry {
  const hash = questionHash(question, company);
  const entries = loadCache().filter((e) => e.questionHash !== hash);
  const entry: CacheEntry = {
    questionHash: hash,
    company,
    question,
    answer,
    createdAt: new Date().toISOString(),
  };
  entries.push(entry);
  saveCache(entries);
  return entry;
}
