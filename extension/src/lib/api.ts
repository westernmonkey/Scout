import { sendMessage } from "./messaging";

const DEFAULT_BACKEND = "http://127.0.0.1:8787";

export function backendUrl(): string {
  return import.meta.env.VITE_BACKEND_URL || DEFAULT_BACKEND;
}

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

export async function parseResume(file: File): Promise<{
  text: string;
  skills: string[];
  education: Array<{ school: string; degree: string; major: string; startDate: string; endDate: string }>;
  workHistory: Array<{ company: string; title: string; startDate: string; endDate: string; description: string }>;
}> {
  const base64 = await fileToBase64(file);
  return sendMessage("PARSE_RESUME", { fileName: file.name, base64 });
}

export async function checkBackendHealth(): Promise<{ ok: boolean; url: string }> {
  return sendMessage("CHECK_BACKEND");
}

export async function suggestAnswer(input: {
  question: string;
  company: string;
  jobDescription: string;
  resumeText: string;
}): Promise<{ suggestion: string; cached: boolean; questionHash: string }> {
  const res = await fetch(`${backendUrl()}/suggest-answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`suggest-answer failed: ${res.status}`);
  return res.json();
}

export interface LearnedPatternResult {
  questionPattern: string;
  answerValue: string;
  fieldType: "text" | "select" | "checkbox" | "radio";
  confidence: number;
  source: "vision-learned";
  learnedAt: string;
}

export interface LearnResult {
  fields: Array<{
    label: string;
    type: string;
    currentValue: string;
    suggestedValue: string;
    reason: string;
  }>;
  patterns: LearnedPatternResult[];
}

export async function learnFromScreenshot(
  screenshot: File,
  profileSummary: string,
  failedFields?: string[],
): Promise<LearnResult> {
  const form = new FormData();
  form.append("screenshot", screenshot);
  form.append("profileSummary", profileSummary);
  if (failedFields?.length) {
    form.append("failedFields", JSON.stringify(failedFields));
  }
  const res = await fetch(`${backendUrl()}/learn-screenshot`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`learn-screenshot failed: ${res.status} ${err}`);
  }
  return res.json();
}

export async function learnFromText(description: string, profileSummary: string): Promise<LearnResult> {
  const res = await fetch(`${backendUrl()}/learn-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description, profileSummary }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`learn-text failed: ${res.status} ${err}`);
  }
  return res.json();
}

export async function getLearnQuota(): Promise<{ remaining: number; limit: number }> {
  const res = await fetch(`${backendUrl()}/learn-quota`);
  if (!res.ok) return { remaining: 50, limit: 50 };
  return res.json();
}
