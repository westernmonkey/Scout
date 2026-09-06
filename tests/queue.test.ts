import { describe, expect, it } from "vitest";
import {
  dedupeQueueItems,
  mergeQueueCandidates,
  mergeQueueWithExisting,
  normalizeUrl,
  parseManualUrls,
  queueCounts,
} from "../src/core/queue";
import type { QueueItem, RawQueueCandidate } from "../src/core/types";

describe("normalizeUrl", () => {
  it("strips tracking params and trailing slash", () => {
    expect(normalizeUrl("https://jobs.lever.co/acme/abc?utm_source=x&gh_src=y/")).toBe(
      "https://jobs.lever.co/acme/abc",
    );
  });
});

describe("queue merge", () => {
  it("dedupes by url across sources", () => {
    const a: RawQueueCandidate = {
      source: "simplify",
      company: "Acme",
      role: "Intern",
      url: "https://boards.greenhouse.io/acme/jobs/1",
    };
    const b: RawQueueCandidate = {
      source: "manual",
      company: "Acme",
      role: "Intern",
      url: "https://boards.greenhouse.io/acme/jobs/1?utm_source=feed",
    };
    const merged = mergeQueueCandidates([a], [b]);
    expect(merged).toHaveLength(1);
  });

  it("preserves submitted state when rebuilding", () => {
    const existing: QueueItem[] = [
      {
        id: "1",
        source: "simplify",
        company: "Acme",
        role: "Intern",
        url: "https://boards.greenhouse.io/acme/jobs/1",
        status: "opened",
        createdAt: "2026-01-01T00:00:00.000Z",
        submitted: true,
      },
    ];
    const candidates: RawQueueCandidate[] = [
      {
        source: "simplify",
        company: "Acme",
        role: "Intern",
        url: "https://boards.greenhouse.io/acme/jobs/1",
      },
      {
        source: "simplify",
        company: "Beta",
        role: "Intern",
        url: "https://boards.greenhouse.io/beta/jobs/2",
      },
    ];
    const { items, added } = mergeQueueWithExisting(existing, candidates);
    expect(added).toBe(1);
    expect(items.find((i) => i.company === "Acme")?.submitted).toBe(true);
  });

  it("counts statuses", () => {
    const items: QueueItem[] = [
      {
        id: "1",
        source: "manual",
        company: "A",
        role: "R",
        url: "https://example.com/1",
        status: "pending",
        createdAt: "",
      },
      {
        id: "2",
        source: "manual",
        company: "B",
        role: "R",
        url: "https://example.com/2",
        status: "opened",
        createdAt: "",
      },
    ];
    expect(queueCounts(items).pending).toBe(1);
    expect(queueCounts(items).opened).toBe(1);
    expect(queueCounts(items).total).toBe(2);
  });

  it("parses pasted urls as manual", () => {
    const parsed = parseManualUrls("see https://jobs.lever.co/x/y and https://boards.greenhouse.io/z/jobs/9");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.source).toBe("manual");
  });

  it("dedupeQueueItems keeps preferred status", () => {
    const items: QueueItem[] = [
      {
        id: "a",
        source: "simplify",
        company: "Acme",
        role: "Intern",
        url: "https://boards.greenhouse.io/acme/jobs/1",
        status: "pending",
        createdAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: "b",
        source: "manual",
        company: "Acme",
        role: "Intern",
        url: "https://boards.greenhouse.io/acme/jobs/1",
        status: "opened",
        createdAt: "2026-01-01T00:00:00.000Z",
        submitted: true,
      },
    ];
    const out = dedupeQueueItems(items);
    expect(out).toHaveLength(1);
    expect(out[0]!.submitted).toBe(true);
  });
});

describe("jobright markdown feed", () => {
  it("keeps jobright.ai title URLs and parses postedAt", async () => {
    const { parseJobrightMarkdown } = await import("../src/background/queue/feeds");
    const md = `
| Company | Job Title | Location | Date Posted |
| --- | --- | --- | --- |
| **Acme** | **[SWE Intern](https://jobright.ai/jobs/info/abc123)** | Remote | Mar 1, 2026 |
`;
    const rows = parseJobrightMarkdown(md, "jobright-swe", "https://example.com/README.md");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toContain("jobright.ai");
    expect(rows[0]!.role).toMatch(/SWE Intern/i);
    expect(rows[0]!.postedAt).toBeTruthy();
  });
});
