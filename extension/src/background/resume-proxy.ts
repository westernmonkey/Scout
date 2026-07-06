import type { ParsedResume } from "@shared/resume-parser";
import { parseResumeText } from "@shared/resume-parser";

const DEFAULT_BACKEND = "http://127.0.0.1:8787";

export function backendUrl(): string {
  return import.meta.env.VITE_BACKEND_URL || DEFAULT_BACKEND;
}

function isTextResume(fileName: string): boolean {
  return /\.(txt|md|text)$/i.test(fileName);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${backendUrl()}/health`, { signal: AbortSignal.timeout(2500) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function parseResumeFromPayload(fileName: string, base64: string): Promise<ParsedResume> {
  const bytes = base64ToBytes(base64);

  try {
    const blob = new Blob([bytes]);
    const form = new FormData();
    form.append("resume", blob, fileName);
    const res = await fetch(`${backendUrl()}/parse-resume`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`parse-resume failed: ${res.status}`);
    return res.json();
  } catch (e) {
    if (isTextResume(fileName)) {
      const text = new TextDecoder().decode(bytes);
      return parseResumeText(text);
    }
    const hint =
      "PDF/DOC resumes need the Scout backend running locally. In a terminal run: cd extension-backend && npm install && npm run dev";
    if (e instanceof TypeError || String(e).includes("Failed to fetch")) {
      throw new Error(hint);
    }
    throw e instanceof Error ? e : new Error(String(e));
  }
}
