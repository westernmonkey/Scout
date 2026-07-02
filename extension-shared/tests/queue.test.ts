import { describe, expect, it } from "vitest";
import { mergeQueueCandidates, parseManualUrls, queueCounts } from "../src/queue";

describe("queue merge", () => {
  it("dedupes by url with radar priority", () => {
    const radar = [{ source: "radar" as const, company: "A", role: "Intern", url: "https://jobs.lever.co/a/1" }];
    const simplify = [{ source: "simplify" as const, company: "A", role: "Intern", url: "https://jobs.lever.co/a/1/" }];
    const manual = [{ source: "jobright" as const, company: "", role: "", url: "https://boards.greenhouse.io/x/2" }];
    const merged = mergeQueueCandidates(radar, simplify, manual);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.source).toBe("radar");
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
