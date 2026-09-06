// docs: https://github.com/Hipo/university-domains-list
import { SCHOOLS_JSON_URL, STORAGE_KEYS, TIMEOUTS } from "../config";

interface UniRow {
  name?: string;
  country?: string;
}

export async function getUsSchools(): Promise<string[]> {
  const cached = await chrome.storage.local.get(STORAGE_KEYS.schoolsCache);
  const existing = cached[STORAGE_KEYS.schoolsCache] as { schools?: string[]; fetchedAt?: string } | undefined;
  if (existing?.schools?.length) return existing.schools;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUTS.fetchMs * 2);
    const res = await fetch(SCHOOLS_JSON_URL, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return [];
    const rows = (await res.json()) as UniRow[];
    const schools = [
      ...new Set(
        rows
          .filter((r) => /united states/i.test(r.country ?? ""))
          .map((r) => (r.name ?? "").trim())
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));
    await chrome.storage.local.set({
      [STORAGE_KEYS.schoolsCache]: { schools, fetchedAt: new Date().toISOString() },
    });
    return schools;
  } catch {
    return [];
  }
}
