import { describe, expect, it } from "vitest";
import {
  normalizeSchool,
  schoolVariants,
} from "../src/core/education-options";
import { bigramSimilarity } from "../src/core/text";

describe("normalizeSchool", () => {
  it("collapses UW-Madison spellings", () => {
    const names = [
      "University of Wisconsin-Madison",
      "University of Wisconsin - Madison",
      "University of Wisconsin, Madison",
      "UW-Madison",
    ];
    const keys = names.map(normalizeSchool);
    expect(new Set(keys).size).toBeLessThan(names.length);
    expect(normalizeSchool("University of Wisconsin-Madison")).toBe(
      normalizeSchool("University of Wisconsin - Madison"),
    );
    expect(normalizeSchool("University of Wisconsin-Madison")).toBe(
      normalizeSchool("University of Wisconsin, Madison"),
    );
  });
});

describe("schoolVariants", () => {
  it("emits hyphen, spaced, and comma forms", () => {
    const variants = schoolVariants("University of Wisconsin-Madison");
    expect(variants).toEqual(
      expect.arrayContaining([
        "University of Wisconsin-Madison",
        "University of Wisconsin - Madison",
        "University of Wisconsin, Madison",
        "UW-Madison",
      ]),
    );
  });
});

describe("bigramSimilarity", () => {
  it("ranks Wisconsin-Madison above Wisconsin-Milwaukee", () => {
    const target = "University of Wisconsin - Madison";
    const madison = bigramSimilarity(target, "University of Wisconsin-Madison");
    const milwaukee = bigramSimilarity(target, "University of Wisconsin-Milwaukee");
    expect(madison).toBeGreaterThan(milwaukee);
    expect(madison).toBeGreaterThanOrEqual(0.8);
  });
});
