import { describe, expect, it } from "vitest";
import {
  dedupeQueueItems,
  mergeQueueCandidates,
  mergeQueueWithExisting,
  normalizeUrl,
  parseManualUrls,
  queueCounts,
} from "../src/queue";
import type { QueueItem } from "../src/types";

describe("queue merge", () => {
  it("dedupes by url with radar priority", () => {
    const radar = [{ source: "radar" as const, company: "A", role: "Intern", url: "https://jobs.lever.co/a/1" }];
    const simplify = [{ source: "simplify" as const, company: "A", role: "Intern", url: "https://jobs.lever.co/a/1/" }];
    const manual = [{ source: "jobright" as const, company: "", role: "", url: "https://boards.greenhouse.io/x/2" }];
    const merged = mergeQueueCandidates(radar, simplify, manual);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.source).toBe("radar");
  });

  it("strips tracking params when normalizing urls", () => {
    expect(
      normalizeUrl("https://jobs.lever.co/a/1/?utm_source=foo"),
    ).toBe("https://jobs.lever.co/a/1");
  });

  it("preserves applied state when rebuilding queue", () => {
    const existing: QueueItem[] = [
      {
        id: "applied-1",
        source: "ats",
        company: "Epic",
        role: "PM Intern",
        url: "https://jobs.lever.co/epic/1",
        status: "opened",
        createdAt: "2026-01-01",
        submitted: true,
      },
      {
        id: "pending-1",
        source: "ats",
        company: "Intuitive",
        role: "PM Intern",
        url: "https://jobs.smartrecruiters.com/intuitive/1",
        status: "pending",
        createdAt: "2026-01-02",
      },
    ];
    const candidates = [
      { source: "ats" as const, company: "Epic", role: "PM Intern", url: "https://jobs.lever.co/epic/1/" },
      { source: "ats" as const, company: "NewCo", role: "PM Intern", url: "https://jobs.lever.co/newco/2" },
    ];

    const { items, added } = mergeQueueWithExisting(existing, candidates);
    expect(added).toBe(1);
    expect(items).toHaveLength(3);
    expect(items.find((i) => i.id === "applied-1")?.submitted).toBe(true);
    expect(items.find((i) => i.url.includes("newco"))?.status).toBe("pending");
  });

  it("collapses duplicate existing queue items keeping applied state", () => {
    const items: QueueItem[] = [
      {
        id: "dup-a",
        source: "ats",
        company: "Epic",
        role: "PM Intern",
        url: "https://jobs.lever.co/epic/1",
        status: "pending",
        createdAt: "2026-01-01",
      },
      {
        id: "dup-b",
        source: "ats",
        company: "Epic",
        role: "PM Intern",
        url: "https://jobs.lever.co/epic/1/",
        status: "opened",
        createdAt: "2026-01-02",
        submitted: true,
      },
    ];

    const deduped = dedupeQueueItems(items);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.submitted).toBe(true);
    expect(deduped[0]?.id).toBe("dup-b");
  });

  it("parses manual urls from pasted text", () => {
    const parsed = parseManualUrls("check https://jobs.lever.co/foo/apply and https://boards.greenhouse.io/bar");
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.source).toBe("jobright");
  });

  it("counts queue statuses", () => {
    const counts = queueCounts([
      { id: "1", source: "radar", company: "A", role: "R", url: "u1", status: "pending", createdAt: "" },
      { id: "2", source: "radar", company: "B", role: "R", url: "u2", status: "filled", createdAt: "" },
    ]);
    expect(counts.pending).toBe(1);
    expect(counts.filled).toBe(1);
  });
});
