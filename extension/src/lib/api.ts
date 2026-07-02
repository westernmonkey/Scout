const DEFAULT_BACKEND = "http://127.0.0.1:8787";

export function backendUrl(): string {
  return import.meta.env.VITE_BACKEND_URL || DEFAULT_BACKEND;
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

export async function parseResume(file: File): Promise<{
  text: string;
  skills: string[];
  education: Array<{ school: string; degree: string; major: string; startDate: string; endDate: string }>;
  workHistory: Array<{ company: string; title: string; startDate: string; endDate: string; description: string }>;
}> {
  const form = new FormData();
  form.append("resume", file);
  const res = await fetch(`${backendUrl()}/parse-resume`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`parse-resume failed: ${res.status}`);
  return res.json();
}
